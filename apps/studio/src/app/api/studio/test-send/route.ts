import { NextResponse } from "next/server";
import { z } from "zod";
import type { Spec } from "@json-render/core";
import { renderEmailSpec } from "@mailshot/email-components";
import type { EmailBrandTheme } from "@mailshot/shared";
import { tryGetAdmin } from "@/lib/studio-context";

export const runtime = "nodejs";

const testSendSchema = z.object({
  to: z.string().trim().email("Enter a valid recipient email address."),
  subject: z.string().trim().min(1, "Subject line is required."),
  spec: z.object({
    root: z.string().min(1),
    elements: z.record(z.unknown()),
  }),
  theme: z.record(z.unknown()).optional(),
  sender: z.object({
    fromEmail: z.string().trim().email("Enter a valid sender email address."),
    fromName: z.string().trim().min(1, "Sender name is required."),
    replyToEmail: z
      .string()
      .trim()
      .email("Enter a valid reply-to email address.")
      .optional()
      .or(z.literal("")),
  }),
  sampleData: z.record(z.unknown()).optional(),
});

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
  }

  const parsed = testSendSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message ?? "Invalid test send request.",
        details: parsed.error.flatten(),
      },
      { status: 400 },
    );
  }

  const { admin, error: adminError } = tryGetAdmin();
  if (!admin) {
    return NextResponse.json(
      {
        error:
          adminError ??
          "AWS stack is not configured. Configure SES and AWS credentials in /settings.",
      },
      { status: 400 },
    );
  }

  const { to, subject, spec, theme, sender, sampleData } = parsed.data;

  try {
    const rendered = await renderEmailSpec(
      spec as unknown as Spec,
      theme as Partial<EmailBrandTheme> | undefined,
    );

    const result = await admin.templates.sendTestEmail({
      to,
      subject,
      html: rendered.html,
      text: rendered.text,
      sender: {
        fromEmail: sender.fromEmail,
        fromName: sender.fromName,
        ...(sender.replyToEmail ? { replyToEmail: sender.replyToEmail } : {}),
      },
      sampleData: sampleData ?? { firstName: "Alex", email: to },
    });

    return NextResponse.json({
      ok: true,
      messageId: result.messageId,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Failed to send test email via AWS SES.",
      },
      { status: 500 },
    );
  }
}
