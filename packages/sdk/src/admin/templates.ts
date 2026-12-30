import {
  type S3Client,
  ListObjectsV2Command,
  GetObjectCommand,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import { type DynamoDBClient, GetItemCommand } from "@aws-sdk/client-dynamodb";
import { type SESv2Client, SendEmailCommand } from "@aws-sdk/client-sesv2";
import { marshall, unmarshall } from "@aws-sdk/util-dynamodb";
import { Liquid } from "liquidjs";
import {
  normalizeEmail,
  subscriberPK,
  PROFILE_SK,
  SUPPRESSION_SK,
  extractAttributes,
  formatFromAddress,
  htmlToPlainText,
} from "@mailshot/shared";
import type { EmailTemplateSpecDocument, SenderConfig, SuppressionRecord } from "@mailshot/shared";
import type { MailshotAdminConfig } from "./config.js";

const liquid = new Liquid();

export interface TemplateListItem {
  key: string;
  templateKey: string;
  size: number;
  lastModified?: string;
  hasHtml: boolean;
  hasText: boolean;
  hasSpec: boolean;
}

export interface PublishTemplateInput {
  templateKey: string;
  html: string;
  text?: string;
  spec?: EmailTemplateSpecDocument;
}

export interface SendTestEmailInput {
  to: string;
  subject: string;
  html: string;
  text?: string;
  sender: Pick<SenderConfig, "fromEmail" | "fromName" | "replyToEmail">;
  sampleData?: Record<string, unknown>;
  /** Explicit override to skip suppression check (defaults to false / strict). */
  bypassSuppression?: boolean;
}

export interface UploadMediaResult {
  key: string;
  url: string;
  s3Uri: string;
  hosted: boolean;
}

export async function renderLiquid(
  template: string,
  variables: Record<string, unknown>,
): Promise<string> {
  return liquid.parseAndRender(template, {
    unsubscribeUrl: "https://example.com/unsubscribe?token=preview",
    currentYear: new Date().getFullYear(),
    ...variables,
  });
}

function normalizeTemplateKey(key: string): string {
  return key.replace(/\.(html|txt|email\.json)$/, "");
}

export class TemplatesService {
  constructor(
    private readonly config: MailshotAdminConfig,
    private readonly s3: S3Client,
    private readonly dynamo: DynamoDBClient,
    private readonly ses: SESv2Client,
  ) {}

  async listRaw(
    prefix?: string,
  ): Promise<Array<{ key?: string; size?: number; lastModified?: string }>> {
    const items: Array<{ key?: string; size?: number; lastModified?: string }> = [];
    let continuationToken: string | undefined;

    do {
      const res = await this.s3.send(
        new ListObjectsV2Command({
          Bucket: this.config.templateBucketName,
          Prefix: prefix,
          ...(continuationToken ? { ContinuationToken: continuationToken } : {}),
        }),
      );
      for (const obj of res.Contents ?? []) {
        items.push({
          key: obj.Key,
          size: obj.Size,
          lastModified: obj.LastModified?.toISOString(),
        });
      }
      continuationToken = res.IsTruncated ? res.NextContinuationToken : undefined;
    } while (continuationToken);

    return items;
  }

  async list(prefix?: string): Promise<TemplateListItem[]> {
    const objects = await this.listRaw(prefix);
    const grouped = new Map<string, TemplateListItem>();

    for (const obj of objects) {
      if (!obj.key) continue;
      if (
        !obj.key.endsWith(".html") &&
        !obj.key.endsWith(".txt") &&
        !obj.key.endsWith(".email.json")
      ) {
        continue;
      }

      const templateKey = normalizeTemplateKey(obj.key);
      const existing = grouped.get(templateKey) ?? {
        key: `${templateKey}.html`,
        templateKey,
        size: 0,
        lastModified: obj.lastModified,
        hasHtml: false,
        hasText: false,
        hasSpec: false,
      };

      if (obj.key.endsWith(".html")) {
        existing.hasHtml = true;
        existing.size = obj.size ?? existing.size;
      } else if (obj.key.endsWith(".txt")) {
        existing.hasText = true;
      } else if (obj.key.endsWith(".email.json")) {
        existing.hasSpec = true;
      }

      if (
        obj.lastModified &&
        (!existing.lastModified || obj.lastModified > existing.lastModified)
      ) {
        existing.lastModified = obj.lastModified;
      }

      grouped.set(templateKey, existing);
    }

    return [...grouped.values()].sort((a, b) => a.templateKey.localeCompare(b.templateKey));
  }

  async getHtml(templateKey: string): Promise<string> {
    const key = templateKey.endsWith(".html")
      ? templateKey
      : `${normalizeTemplateKey(templateKey)}.html`;
    const res = await this.s3.send(
      new GetObjectCommand({
        Bucket: this.config.templateBucketName,
        Key: key,
      }),
    );
    return (await res.Body?.transformToString()) ?? "";
  }

  async getText(templateKey: string): Promise<string | null> {
    const key = `${normalizeTemplateKey(templateKey)}.txt`;
    try {
      const res = await this.s3.send(
        new GetObjectCommand({
          Bucket: this.config.templateBucketName,
          Key: key,
        }),
      );
      return (await res.Body?.transformToString()) ?? null;
    } catch {
      return null;
    }
  }

  async getSpec(templateKey: string): Promise<EmailTemplateSpecDocument | null> {
    const key = `${normalizeTemplateKey(templateKey)}.email.json`;
    try {
      const res = await this.s3.send(
        new GetObjectCommand({
          Bucket: this.config.templateBucketName,
          Key: key,
        }),
      );
      const raw = await res.Body?.transformToString();
      return raw ? (JSON.parse(raw) as EmailTemplateSpecDocument) : null;
    } catch {
      return null;
    }
  }

  /**
   * Publish compiled HTML, plain-text fallback, and optional @json-render spec directly to S3.
   * Enables creating/editing emails and sending broadcasts from Studio with zero CDK redeploy.
   */
  async publish(input: PublishTemplateInput): Promise<{
    templateKey: string;
    keysWritten: string[];
  }> {
    const base = normalizeTemplateKey(input.templateKey);
    const keysWritten: string[] = [];

    const htmlKey = `${base}.html`;
    await this.s3.send(
      new PutObjectCommand({
        Bucket: this.config.templateBucketName,
        Key: htmlKey,
        Body: input.html,
        ContentType: "text/html; charset=utf-8",
      }),
    );
    keysWritten.push(htmlKey);

    const textContent = input.text ?? htmlToPlainText(input.html);
    const textKey = `${base}.txt`;
    await this.s3.send(
      new PutObjectCommand({
        Bucket: this.config.templateBucketName,
        Key: textKey,
        Body: textContent,
        ContentType: "text/plain; charset=utf-8",
      }),
    );
    keysWritten.push(textKey);

    if (input.spec) {
      const specKey = `${base}.email.json`;
      await this.s3.send(
        new PutObjectCommand({
          Bucket: this.config.templateBucketName,
          Key: specKey,
          Body: JSON.stringify(input.spec, null, 2),
          ContentType: "application/json; charset=utf-8",
        }),
      );
      keysWritten.push(specKey);
    }

    return { templateKey: base, keysWritten };
  }

  /**
   * Upload an image or GIF asset to the template bucket under `_media/`.
   * Returns a public URL with `hosted: true` only when `mediaBaseUrl` (or `MEDIA_BASE_URL`) is configured,
   * because the default template bucket blocks public access.
   */
  async uploadMedia(input: {
    filename: string;
    contentType: string;
    body: Uint8Array;
  }): Promise<UploadMediaResult> {
    const cleanName = input.filename
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 80);
    const key = `_media/${Date.now()}-${cleanName || "asset"}`;

    await this.s3.send(
      new PutObjectCommand({
        Bucket: this.config.templateBucketName,
        Key: key,
        Body: input.body,
        ContentType: input.contentType,
        CacheControl: "public, max-age=31536000, immutable",
      }),
    );

    const s3Uri = `s3://${this.config.templateBucketName}/${key}`;
    const mediaBaseUrl = this.config.mediaBaseUrl?.trim() || process.env.MEDIA_BASE_URL?.trim();
    if (mediaBaseUrl) {
      return {
        key,
        url: `${mediaBaseUrl.replace(/\/+$/, "")}/${key}`,
        s3Uri,
        hosted: true,
      };
    }

    return { key, url: s3Uri, s3Uri, hosted: false };
  }

  async previewWithSubscriber(
    templateKey: string,
    email: string,
  ): Promise<{ html: string } | { error: string }> {
    const profileResult = await this.dynamo.send(
      new GetItemCommand({
        TableName: this.config.tableName,
        Key: marshall({ PK: subscriberPK(email), SK: PROFILE_SK }),
      }),
    );

    const profile = profileResult.Item ? unmarshall(profileResult.Item) : null;
    if (!profile) {
      return { error: `Subscriber ${email} not found` };
    }

    const html = await this.getHtml(templateKey);
    const attrs = extractAttributes(profile);
    const rendered = await liquid.parseAndRender(html, {
      email: profile.email,
      firstName: profile.firstName,
      ...attrs,
      unsubscribeUrl: "https://example.com/unsubscribe?token=preview",
      currentYear: new Date().getFullYear(),
    });

    return { html: rendered };
  }

  async renderLiquid(template: string, variables: Record<string, unknown>): Promise<string> {
    return renderLiquid(template, variables);
  }

  async validate(templateKey: string): Promise<{
    valid: boolean;
    templateKey: string;
    error?: string;
  }> {
    const html = await this.getHtml(templateKey);
    try {
      await liquid.parse(html);
      return { valid: true, templateKey };
    } catch (err) {
      return {
        valid: false,
        templateKey,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  async sendTestEmail(input: SendTestEmailInput): Promise<{ messageId: string }> {
    const toEmail = normalizeEmail(input.to);
    const pk = subscriberPK(toEmail);

    if (!input.bypassSuppression) {
      const [suppRes, profileRes] = await Promise.all([
        this.dynamo.send(
          new GetItemCommand({
            TableName: this.config.tableName,
            Key: marshall({ PK: pk, SK: SUPPRESSION_SK }),
          }),
        ),
        this.dynamo.send(
          new GetItemCommand({
            TableName: this.config.tableName,
            Key: marshall({ PK: pk, SK: PROFILE_SK }),
            ProjectionExpression: "suppressed",
          }),
        ),
      ]);

      if (suppRes.Item) {
        const record = unmarshall(suppRes.Item) as SuppressionRecord;
        const reasonText =
          record.reason === "complaint"
            ? "a previous spam complaint"
            : record.bounceType
              ? `a previous ${record.bounceType.toLowerCase()} bounce`
              : "a previous bounce";
        throw new Error(
          `Cannot send test email to ${toEmail} because this address is suppressed due to ${reasonText}. Remove the suppression first or use another recipient.`,
        );
      }

      if (profileRes.Item && unmarshall(profileRes.Item).suppressed === true) {
        throw new Error(
          `Cannot send test email to ${toEmail} because this subscriber is marked as suppressed. Remove the suppression first or use another recipient.`,
        );
      }
    }

    const vars = input.sampleData ?? {};
    const renderedHtml = await this.renderLiquid(input.html, vars);
    const renderedText = await this.renderLiquid(input.text ?? htmlToPlainText(input.html), vars);
    const renderedSubject = (await this.renderLiquid(input.subject, vars))
      .replace(/[\r\n]+/g, " ")
      .trim();

    const fromAddress = formatFromAddress(input.sender.fromName, input.sender.fromEmail);
    const cleanReplyTo = input.sender.replyToEmail?.replace(/[\r\n]/g, "").trim();

    const res = await this.ses.send(
      new SendEmailCommand({
        FromEmailAddress: fromAddress,
        Destination: { ToAddresses: [toEmail] },
        ...(cleanReplyTo ? { ReplyToAddresses: [cleanReplyTo] } : {}),
        ...(this.config.sesConfigSetName
          ? { ConfigurationSetName: this.config.sesConfigSetName }
          : {}),
        Content: {
          Simple: {
            Subject: { Data: `[Test] ${renderedSubject}`, Charset: "UTF-8" },
            Body: {
              Html: { Data: renderedHtml, Charset: "UTF-8" },
              Text: { Data: renderedText, Charset: "UTF-8" },
            },
          },
        },
      }),
    );

    return { messageId: res.MessageId ?? "unknown" };
  }
}
