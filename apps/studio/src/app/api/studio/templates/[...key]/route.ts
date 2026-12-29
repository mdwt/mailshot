import * as fs from "node:fs";
import * as path from "node:path";
import { NextResponse } from "next/server";
import type { EmailTemplateSpecDocument } from "@mailshot/shared";
import { toFriendlyError } from "@/lib/errors";
import { getProjectDir, tryGetAdmin } from "@/lib/studio-context";

export const runtime = "nodejs";

const SAFE_SEGMENT = /^[a-zA-Z0-9._-]+$/;

function normalizeKey(segments: string[]): string | null {
  const cleaned = segments.map((s) => decodeURIComponent(s).trim()).filter(Boolean);
  if (cleaned.length === 0) return null;
  for (const seg of cleaned) {
    if (seg === "." || seg === ".." || !SAFE_SEGMENT.test(seg)) {
      return null;
    }
  }
  return cleaned.join("/").replace(/\.(html|txt|email\.json)$/i, "");
}

function readLocalTemplate(
  projectDir: string,
  templateKey: string,
): {
  html: string | null;
  text: string | null;
  spec: EmailTemplateSpecDocument | null;
} | null {
  const parts = templateKey.split("/");
  const seqId = parts.length > 1 ? parts[0]! : "broadcasts";
  const name = parts.length > 1 ? parts.slice(1).join("-") : parts[0]!;

  const buildDir = path.join(projectDir, "build", seqId, "templates");
  const htmlPath = path.join(buildDir, `${name}.html`);
  const textPath = path.join(buildDir, `${name}.txt`);
  const buildSpecPath = path.join(buildDir, `${name}.email.json`);
  const seqSpecPath = path.join(projectDir, "sequences", seqId, "specs", `${name}.email.json`);

  const html = fs.existsSync(htmlPath) ? fs.readFileSync(htmlPath, "utf-8") : null;
  const text = fs.existsSync(textPath) ? fs.readFileSync(textPath, "utf-8") : null;

  let spec: EmailTemplateSpecDocument | null = null;
  const specFile = fs.existsSync(seqSpecPath)
    ? seqSpecPath
    : fs.existsSync(buildSpecPath)
      ? buildSpecPath
      : null;

  if (specFile) {
    try {
      spec = JSON.parse(fs.readFileSync(specFile, "utf-8")) as EmailTemplateSpecDocument;
    } catch {
      spec = null;
    }
  }

  if (html === null && text === null && spec === null) {
    return null;
  }

  return { html, text, spec };
}

export async function GET(_request: Request, context: { params: Promise<{ key: string[] }> }) {
  try {
    const { key } = await context.params;
    const templateKey = normalizeKey(key ?? []);
    if (!templateKey) {
      return NextResponse.json(
        {
          title: "Invalid template key",
          error: "Choose a valid template name using letters, numbers, dashes, or slashes.",
        },
        { status: 400 },
      );
    }

    const { admin } = tryGetAdmin();
    const projectDir = getProjectDir();

    let html: string | null = null;
    let text: string | null = null;
    let spec: EmailTemplateSpecDocument | null = null;
    let source: "s3" | "local" | null = null;

    if (admin) {
      try {
        const [s3Html, s3Text, s3Spec] = await Promise.all([
          admin.templates.getHtml(templateKey).catch(() => null),
          admin.templates.getText(templateKey).catch(() => null),
          admin.templates.getSpec(templateKey).catch(() => null),
        ]);

        if (s3Html !== null || s3Text !== null || s3Spec !== null) {
          html = s3Html;
          text = s3Text;
          spec = s3Spec;
          source = "s3";
        }
      } catch {
        // Fall back to local disk below.
      }
    }

    if (projectDir && (source === null || !spec)) {
      const local = readLocalTemplate(projectDir, templateKey);
      if (local) {
        if (source === null) {
          html = local.html;
          text = local.text;
          spec = local.spec;
          source = "local";
        } else if (!spec && local.spec) {
          spec = local.spec;
        }
      }
    }

    if (source === null) {
      return NextResponse.json(
        {
          title: "Template not found",
          error: `We couldn't find a saved template named "${templateKey}".`,
        },
        { status: 404 },
      );
    }

    return NextResponse.json({
      templateKey,
      html: html ?? "",
      text: text ?? "",
      spec,
      source,
    });
  } catch (err) {
    const friendly = toFriendlyError(err, "load the template");
    return NextResponse.json(
      {
        title: friendly.title,
        error: friendly.message,
        action: friendly.action,
      },
      { status: 500 },
    );
  }
}
