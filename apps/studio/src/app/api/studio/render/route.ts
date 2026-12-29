import { NextResponse } from "next/server";
import { z } from "zod";
import type { Spec } from "@json-render/core";
import { renderEmailSpec } from "@mailshot/email-components";
import { TemplatesService } from "@mailshot/sdk/admin";
import { extractAttributes, type EmailBrandTheme } from "@mailshot/shared";
import { formatFriendlyError, toFriendlyError } from "@/lib/errors";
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
    return NextResponse.json(
      {
        title: "Invalid render request",
        error: "We couldn't read the email data sent to preview.",
      },
      { status: 400 },
    );
  }

  const parsed = renderRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        title: "Invalid email specification",
        error: "Make sure the JSON spec includes both a root key and an elements map.",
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
      {
        title: "Nothing to render",
        error: "Provide an email specification or HTML source to render a preview.",
      },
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
        subscriberWarning = "AWS isn't connected yet. Previewing with sample data instead.";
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
            subscriberWarning = `No subscriber matched "${trimmedEmail}". Showing sample data.`;
          }
        } catch (err) {
          subscriberFound = false;
          subscriberWarning = formatFriendlyError(err, "look up that subscriber");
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
    const friendly = toFriendlyError(err, "render the email preview");
    return NextResponse.json(
      {
        title: friendly.title,
        error: friendly.message,
        action: friendly.action,
      },
      { status: 400 },
    );
  }
}
