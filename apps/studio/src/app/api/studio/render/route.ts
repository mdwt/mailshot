import { NextResponse } from "next/server";
import { z } from "zod";
import type { Spec } from "@json-render/core";
import { renderEmailSpec } from "@mailshot/email-components";
import { TemplatesService } from "@mailshot/sdk/admin";
import { extractAttributes, type EmailBrandTheme } from "@mailshot/shared";
import { tryGetAdmin } from "@/lib/studio-context";

export const runtime = "nodejs";

const renderRequestSchema = z.object({
  spec: z
    .object({
      root: z.string().min(1),
      elements: z.record(z.unknown()),
    })
    .optional(),
  rawHtml: z.string().optional(),
  rawText: z.string().optional(),
  theme: z.record(z.unknown()).optional(),
  subject: z.string().optional(),
  sampleData: z.record(z.unknown()).optional(),
  subscriberEmail: z.string().optional(),
});

const DEFAULT_SAMPLE_DATA: Record<string, unknown> = {
  firstName: "Alex",
  email: "alex@example.com",
  company: "Northwind",
  plan: "Pro",
  unsubscribeUrl: "https://example.com/unsubscribe?token=preview",
};

async function applyLiquid(
  template: string,
  variables: Record<string, unknown>,
  admin: ReturnType<typeof tryGetAdmin>["admin"],
): Promise<string> {
  if (admin) {
    return admin.templates.renderLiquid(template, variables);
  }
  return TemplatesService.prototype.renderLiquid(template, variables);
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
  }

  const parsed = renderRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid render payload.",
        details: parsed.error.flatten(),
      },
      { status: 400 },
    );
  }

  const {
    spec,
    rawHtml: inputHtml,
    rawText: inputText,
    theme,
    subject = "",
    sampleData,
    subscriberEmail,
  } = parsed.data;

  if (!spec && typeof inputHtml !== "string") {
    return NextResponse.json(
      { error: "Provide either a valid email spec or rawHtml to render." },
      { status: 400 },
    );
  }

  try {
    let rawHtml = inputHtml ?? "";
    let rawText = inputText ?? "";

    if (spec) {
      const rendered = await renderEmailSpec(
        spec as unknown as Spec,
        theme as Partial<EmailBrandTheme> | undefined,
      );
      rawHtml = rendered.html;
      rawText = rendered.text;
    }

    const { admin } = tryGetAdmin();
    let variables: Record<string, unknown> = {
      ...DEFAULT_SAMPLE_DATA,
      ...(sampleData ?? {}),
      currentYear: new Date().getFullYear(),
    };

    let subscriberFound: boolean | undefined;
    let subscriberWarning: string | undefined;
    let subscriberData: Record<string, unknown> | undefined;

    const trimmedEmail = subscriberEmail?.trim();
    if (trimmedEmail) {
      if (!admin) {
        subscriberFound = false;
        subscriberWarning =
          "AWS stack is not configured. Using sample data instead of live DynamoDB lookup.";
      } else {
        try {
          const detail = await admin.subscribers.get(trimmedEmail);
          if (detail.profile) {
            const attrs = extractAttributes(detail.profile);
            subscriberData = {
              email: detail.profile.email,
              firstName: detail.profile.firstName,
              ...attrs,
            };
            variables = {
              ...variables,
              ...subscriberData,
            };
            subscriberFound = true;
          } else {
            subscriberFound = false;
            subscriberWarning = `Subscriber "${trimmedEmail}" was not found in DynamoDB.`;
          }
        } catch (err) {
          subscriberFound = false;
          subscriberWarning =
            err instanceof Error
              ? `Subscriber lookup failed: ${err.message}`
              : "Subscriber lookup failed.";
        }
      }
    }

    const [previewHtml, previewText, renderedSubject] = await Promise.all([
      applyLiquid(rawHtml, variables, admin),
      applyLiquid(rawText, variables, admin),
      applyLiquid(subject, variables, admin),
    ]);

    return NextResponse.json({
      rawHtml,
      rawText,
      previewHtml,
      previewText,
      renderedSubject,
      subscriberFound,
      subscriberWarning,
      subscriberData,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Failed to render email specification.",
      },
      { status: 400 },
    );
  }
}
