import { S3Client, GetObjectCommand } from "@aws-sdk/client-s3";
import { Liquid } from "liquidjs";
import { TEMPLATE_CACHE_TTL_MS, htmlToPlainText } from "@mailshot/shared";
import { createLogger } from "./logger.js";

const logger = createLogger("template-renderer");
const s3 = new S3Client({});
const liquid = new Liquid();

// Module-level caches survive across warm invocations
const templateCache = new Map<string, { html: string; fetchedAt: number }>();
const textTemplateCache = new Map<string, { text: string | null; fetchedAt: number }>();

function isMissingObjectError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { name?: string; Code?: string; $metadata?: { httpStatusCode?: number } };
  return (
    e.name === "NoSuchKey" ||
    e.name === "NotFound" ||
    e.Code === "NoSuchKey" ||
    e.$metadata?.httpStatusCode === 404
  );
}

async function fetchTemplate(bucket: string, templateKey: string): Promise<string> {
  const cached = templateCache.get(templateKey);
  if (cached && Date.now() - cached.fetchedAt < TEMPLATE_CACHE_TTL_MS) {
    logger.debug("Template cache hit", { templateKey });
    return cached.html;
  }

  logger.debug("Fetching template from S3", { bucket, key: `${templateKey}.html` });
  const result = await s3.send(
    new GetObjectCommand({
      Bucket: bucket,
      Key: `${templateKey}.html`,
    }),
  );

  const html = (await result.Body?.transformToString()) ?? "";
  templateCache.set(templateKey, { html, fetchedAt: Date.now() });
  logger.debug("Template fetched and cached", { templateKey, length: html.length });
  return html;
}

async function fetchOptionalTextTemplate(
  bucket: string,
  templateKey: string,
): Promise<string | null> {
  const cached = textTemplateCache.get(templateKey);
  if (cached && Date.now() - cached.fetchedAt < TEMPLATE_CACHE_TTL_MS) {
    logger.debug("Text template cache hit", { templateKey, found: cached.text !== null });
    return cached.text;
  }

  logger.debug("Fetching optional text template from S3", { bucket, key: `${templateKey}.txt` });
  try {
    const result = await s3.send(
      new GetObjectCommand({
        Bucket: bucket,
        Key: `${templateKey}.txt`,
      }),
    );
    const raw = (await result.Body?.transformToString()) ?? "";
    const text = raw.trim().length > 0 ? raw : null;
    textTemplateCache.set(templateKey, { text, fetchedAt: Date.now() });
    logger.debug("Text template fetched and cached", { templateKey, length: raw.length });
    return text;
  } catch (err) {
    if (isMissingObjectError(err)) {
      textTemplateCache.set(templateKey, { text: null, fetchedAt: Date.now() });
      logger.debug("Optional text template not found; using HTML fallback", { templateKey });
      return null;
    }
    logger.warn("Failed to fetch optional text template; using HTML fallback", {
      templateKey,
      error: err instanceof Error ? err.message : String(err),
    });
    return null;
  }
}

export interface RenderContext {
  email: string;
  firstName: string;
  unsubscribeUrl: string;
  currentYear: number;
  [key: string]: unknown;
}

export interface RenderedTemplateBundle {
  html: string;
  text: string;
}

export async function renderString(template: string, context: RenderContext): Promise<string> {
  return liquid.parseAndRender(template, context);
}

export async function renderTemplateBundle(
  bucket: string,
  templateKey: string,
  context: RenderContext,
): Promise<RenderedTemplateBundle> {
  logger.info("Rendering template bundle", { templateKey, email: context.email });
  const [htmlTemplate, textTemplate] = await Promise.all([
    fetchTemplate(bucket, templateKey),
    fetchOptionalTextTemplate(bucket, templateKey),
  ]);
  const html = await liquid.parseAndRender(htmlTemplate, context);
  const text = textTemplate
    ? await liquid.parseAndRender(textTemplate, context)
    : htmlToPlainText(html);
  logger.debug("Template bundle rendered", {
    templateKey,
    htmlLength: html.length,
    textLength: text.length,
    usedTextTemplate: textTemplate !== null,
  });
  return { html, text };
}

export async function renderTemplate(
  bucket: string,
  templateKey: string,
  context: RenderContext,
): Promise<string> {
  logger.info("Rendering template", { templateKey, email: context.email });
  const html = await fetchTemplate(bucket, templateKey);
  const rendered = await liquid.parseAndRender(html, context);
  logger.debug("Template rendered", { templateKey, outputLength: rendered.length });
  return rendered;
}
