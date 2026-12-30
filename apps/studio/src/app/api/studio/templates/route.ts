import * as fs from "node:fs";
import * as path from "node:path";
import { NextResponse } from "next/server";
import { z } from "zod";
import type { Spec } from "@json-render/core";
import { renderEmailSpec, STARTER_EMAIL_SPECS } from "@mailshot/email-components";
import type { EmailBrandTheme, EmailTemplateSpecDocument } from "@mailshot/shared";
import { formatFriendlyError, toFriendlyError } from "@/lib/errors";
import {
  listLocalSequences,
  saveLocalTemplate,
  type LocalTemplateEntry,
} from "@/lib/local-project";
import { getProjectDir, tryGetAdmin } from "@/lib/studio-context";

export const runtime = "nodejs";

export interface MergedTemplateSummary {
  templateKey: string;
  inS3: boolean;
  inLocal: boolean;
  hasHtml: boolean;
  hasText: boolean;
  hasSpec: boolean;
  updatedAt?: string;
}

function collectStandaloneLocalTemplates(projectDir: string): LocalTemplateEntry[] {
  const byKey = new Map<string, LocalTemplateEntry>();
  const ensure = (key: string): LocalTemplateEntry => {
    let entry = byKey.get(key);
    if (!entry) {
      entry = { key, hasHtml: false, hasSpec: false };
      byKey.set(key, entry);
    }
    return entry;
  };

  const buildRoot = path.join(projectDir, "build");
  if (fs.existsSync(buildRoot)) {
    for (const dirent of fs.readdirSync(buildRoot, { withFileTypes: true })) {
      if (!dirent.isDirectory()) continue;
      const templatesDir = path.join(buildRoot, dirent.name, "templates");
      if (!fs.existsSync(templatesDir)) continue;

      for (const file of fs.readdirSync(templatesDir)) {
        const fullPath = path.join(templatesDir, file);
        const stat = fs.statSync(fullPath);
        if (!stat.isFile()) continue;

        if (file.endsWith(".html")) {
          const name = file.slice(0, -".html".length);
          const entry = ensure(`${dirent.name}/${name}`);
          entry.htmlPath = fullPath;
          entry.hasHtml = true;
          entry.updatedAt = stat.mtime.toISOString();
        } else if (file.endsWith(".txt")) {
          const name = file.slice(0, -".txt".length);
          const entry = ensure(`${dirent.name}/${name}`);
          entry.textPath = fullPath;
        } else if (file.endsWith(".email.json")) {
          const name = file.slice(0, -".email.json".length);
          const entry = ensure(`${dirent.name}/${name}`);
          entry.specPath = fullPath;
          entry.hasSpec = true;
          if (!entry.updatedAt) entry.updatedAt = stat.mtime.toISOString();
        }
      }
    }
  }

  return [...byKey.values()];
}

export async function GET() {
  const { admin } = tryGetAdmin();
  const projectDir = getProjectDir();
  const merged = new Map<string, MergedTemplateSummary>();

  let s3Error: string | undefined;

  if (admin) {
    try {
      const s3Templates = await admin.templates.list();
      for (const item of s3Templates) {
        merged.set(item.templateKey, {
          templateKey: item.templateKey,
          inS3: true,
          inLocal: false,
          hasHtml: item.hasHtml,
          hasText: item.hasText,
          hasSpec: item.hasSpec,
          updatedAt: item.lastModified,
        });
      }
    } catch (err) {
      s3Error = formatFriendlyError(err, "list saved S3 templates");
    }
  }

  if (projectDir) {
    try {
      const sequences = await listLocalSequences(projectDir);
      const localEntries: LocalTemplateEntry[] = [
        ...sequences.flatMap((seq) => seq.templates),
        ...collectStandaloneLocalTemplates(projectDir),
      ];

      for (const item of localEntries) {
        const existing = merged.get(item.key);
        if (existing) {
          existing.inLocal = true;
          existing.hasHtml = existing.hasHtml || item.hasHtml;
          existing.hasText = existing.hasText || Boolean(item.textPath);
          existing.hasSpec = existing.hasSpec || item.hasSpec;
          if (item.updatedAt && (!existing.updatedAt || item.updatedAt > existing.updatedAt)) {
            existing.updatedAt = item.updatedAt;
          }
        } else {
          merged.set(item.key, {
            templateKey: item.key,
            inS3: false,
            inLocal: true,
            hasHtml: item.hasHtml,
            hasText: Boolean(item.textPath),
            hasSpec: item.hasSpec,
            updatedAt: item.updatedAt,
          });
        }
      }
    } catch {
      // Non-fatal: continue with whatever templates were discovered.
    }
  }

  const templates = [...merged.values()].sort((a, b) => a.templateKey.localeCompare(b.templateKey));

  const presets = STARTER_EMAIL_SPECS.map((preset) => ({
    id: preset.id,
    name: preset.name,
    category: preset.category,
    subject: preset.subject,
    previewText: preset.previewText,
  }));

  return NextResponse.json({
    templates,
    presets,
    awsConfigured: admin !== null,
    localAvailable: projectDir !== null,
    s3Error,
  });
}

const publishRequestSchema = z.object({
  templateKey: z
    .string()
    .trim()
    .min(1, "Template key is required.")
    .refine(
      (val) => !val.includes("..") && !val.startsWith("/"),
      "Template key must be a safe relative path (e.g. broadcasts/april-update).",
    ),
  subject: z.string().default(""),
  previewText: z.string().optional(),
  spec: z.object({
    root: z.string().min(1),
    elements: z.record(z.unknown()),
  }),
  theme: z.record(z.unknown()).optional(),
  targets: z
    .object({
      s3: z.boolean().optional(),
      local: z.boolean().optional(),
    })
    .default({ s3: true, local: true }),
});

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      {
        title: "Invalid request",
        error: "We couldn't read the template data sent to publish.",
      },
      { status: 400 },
    );
  }

  const parsed = publishRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        title: "Check template details",
        error: parsed.error.issues[0]?.message ?? "Please check your template details.",
        details: parsed.error.flatten(),
      },
      { status: 400 },
    );
  }

  const { templateKey, subject, previewText, spec, theme, targets } = parsed.data;

  if (!targets.s3 && !targets.local) {
    return NextResponse.json(
      {
        title: "No destination selected",
        error: "Choose at least one publish destination (S3 or local project).",
      },
      { status: 400 },
    );
  }

  const { admin } = tryGetAdmin();
  const projectDir = getProjectDir();

  if (targets.s3 && !admin && (!targets.local || !projectDir)) {
    return NextResponse.json(
      {
        title: "Publish destination unavailable",
        error: "Connect AWS in Settings or open a local Mailshot project to publish templates.",
      },
      { status: 400 },
    );
  }

  try {
    const rendered = await renderEmailSpec(
      spec as unknown as Spec,
      theme as Partial<EmailBrandTheme> | undefined,
    );

    const specDoc: EmailTemplateSpecDocument = {
      version: 1,
      name: templateKey,
      subject,
      previewText: previewText ?? "",
      spec: spec as Record<string, unknown>,
      theme: theme as Partial<EmailBrandTheme> | undefined,
      updatedAt: new Date().toISOString(),
    };

    const results: {
      s3?: { templateKey: string; keysWritten: string[] };
      local?: { htmlPath: string; textPath?: string; specPath?: string };
      warnings: string[];
    } = { warnings: [] };

    if (targets.s3) {
      if (admin) {
        results.s3 = await admin.templates.publish({
          templateKey,
          html: rendered.html,
          text: rendered.text,
          spec: specDoc,
        });
      } else {
        results.warnings.push("Skipped S3 publish because AWS isn't connected yet.");
      }
    }

    if (targets.local) {
      if (projectDir) {
        results.local = saveLocalTemplate(
          projectDir,
          templateKey,
          rendered.html,
          rendered.text,
          specDoc,
        );
      } else {
        results.warnings.push("Skipped local save because Studio is running in cloud mode.");
      }
    }

    if (!results.s3 && !results.local) {
      return NextResponse.json(
        {
          title: "Couldn't publish template",
          error: results.warnings.join(" ") || "No publish destination was available.",
        },
        { status: 400 },
      );
    }

    return NextResponse.json({
      ok: true,
      templateKey: results.s3?.templateKey ?? templateKey,
      s3: results.s3,
      local: results.local,
      warnings: results.warnings,
      html: rendered.html,
      text: rendered.text,
      spec: specDoc,
    });
  } catch (err) {
    const friendly = toFriendlyError(err, "publish the template");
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
