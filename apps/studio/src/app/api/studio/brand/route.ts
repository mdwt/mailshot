import { NextResponse } from "next/server";
import { z } from "zod";
import { DEFAULT_EMAIL_THEME, resolveEmailTheme } from "@mailshot/email-components";
import type { EmailBrandTheme } from "@mailshot/shared";
import { tryGetAdmin } from "@/lib/studio-context";

export const runtime = "nodejs";

const brandThemeSchema = z.object({
  companyName: z.string().trim().min(1, "Company name is required."),
  logoUrl: z.string().trim().optional(),
  accentColor: z
    .string()
    .trim()
    .regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, "Use a hex color like #d95d16."),
  accentTextColor: z.string().trim().optional(),
  backgroundColor: z.string().trim().optional(),
  surfaceColor: z.string().trim().optional(),
  textColor: z.string().trim().optional(),
  mutedTextColor: z.string().trim().optional(),
  borderColor: z.string().trim().optional(),
  fontFamily: z.string().trim().optional(),
  borderRadius: z.number().min(0).max(24).optional(),
  physicalAddress: z.string().optional(),
  footerLinks: z
    .array(
      z.object({
        label: z.string().trim().min(1),
        href: z.string().trim().min(1),
      }),
    )
    .optional(),
});

export async function GET() {
  const { admin } = tryGetAdmin();
  if (!admin) {
    return NextResponse.json({
      theme: DEFAULT_EMAIL_THEME,
      persisted: false,
      awsConfigured: false,
    });
  }

  try {
    const stored = await admin.brand.getTheme();
    const theme = resolveEmailTheme({
      ...stored,
      physicalAddress:
        stored.physicalAddress !== undefined && stored.physicalAddress !== ""
          ? stored.physicalAddress
          : DEFAULT_EMAIL_THEME.physicalAddress,
      footerLinks:
        stored.footerLinks && stored.footerLinks.length > 0
          ? stored.footerLinks
          : DEFAULT_EMAIL_THEME.footerLinks,
    });
    return NextResponse.json({
      theme,
      persisted: true,
      awsConfigured: true,
    });
  } catch (err) {
    return NextResponse.json({
      theme: DEFAULT_EMAIL_THEME,
      persisted: false,
      awsConfigured: true,
      warning:
        err instanceof Error ? err.message : "Unable to load saved brand theme from DynamoDB.",
    });
  }
}

export async function PUT(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
  }

  const parsed = brandThemeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message ?? "Invalid brand theme settings.",
        details: parsed.error.flatten(),
      },
      { status: 400 },
    );
  }

  const merged: EmailBrandTheme = resolveEmailTheme({
    ...parsed.data,
    logoUrl: parsed.data.logoUrl || undefined,
    footerLinks: parsed.data.footerLinks ?? [],
  });

  const { admin } = tryGetAdmin();
  if (!admin) {
    return NextResponse.json({
      theme: merged,
      persisted: false,
      awsConfigured: false,
      message: "Applied to your preview. Configure AWS in Settings to persist across sessions.",
    });
  }

  try {
    const saved = await admin.brand.saveTheme(merged);
    return NextResponse.json({
      theme: saved,
      persisted: true,
      awsConfigured: true,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Failed to save brand theme to DynamoDB.",
      },
      { status: 500 },
    );
  }
}
