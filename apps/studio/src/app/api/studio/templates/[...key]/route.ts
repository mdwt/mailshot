import { NextResponse } from "next/server";
import type { EmailTemplateSpecDocument } from "@mailshot/shared";
import { errorJson } from "@/lib/api-helpers";
import { parseSafeTemplateKey, readLocalTemplateFiles } from "@/lib/local-templates";
import { getProjectDir, tryGetAdmin } from "@/lib/studio-context";

export const runtime = "nodejs";

export async function GET(_request: Request, context: { params: Promise<{ key: string[] }> }) {
  try {
    const { key } = await context.params;
    const templateKey = parseSafeTemplateKey(key ?? []);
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
      const local = readLocalTemplateFiles(projectDir, templateKey);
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
    return errorJson(err, "load the template", 500);
  }
}
