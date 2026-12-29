import { NextResponse } from "next/server";
import { z } from "zod";
import type { BroadcastFilters } from "@mailshot/shared";
import { tryGetAdmin } from "@/lib/studio-context";

export const dynamic = "force-dynamic";

const senderSchema = z.object({
  fromEmail: z.string().trim().email("Valid sender email is required."),
  fromName: z.string().trim().min(1, "Sender name is required."),
  replyToEmail: z.string().trim().email().optional().or(z.literal("")),
});

const filtersSchema = z
  .object({
    tags: z.array(z.string().trim().min(1)).optional(),
    attributes: z.record(z.string(), z.unknown()).optional(),
  })
  .optional();

const postBroadcastSchema = z.object({
  action: z.enum(["dry_run", "send", "schedule"]),
  broadcastId: z
    .string()
    .trim()
    .min(1, "Broadcast ID is required.")
    .regex(
      /^[a-z0-9][a-z0-9-_]*$/,
      "Broadcast ID must be lowercase kebab-case (letters, numbers, hyphens, underscores).",
    ),
  templateKey: z.string().trim().min(1, "Template is required."),
  subject: z.string().trim().min(1, "Subject line is required."),
  sender: senderSchema,
  filters: filtersSchema,
  scheduledAt: z.string().optional(),
});

function sanitizeFilters(raw?: z.infer<typeof filtersSchema>): BroadcastFilters | undefined {
  if (!raw) return undefined;
  const tags = raw.tags?.map((t) => t.trim()).filter(Boolean);
  const attributes =
    raw.attributes && Object.keys(raw.attributes).length > 0 ? raw.attributes : undefined;

  if ((!tags || tags.length === 0) && !attributes) {
    return undefined;
  }

  return {
    ...(tags && tags.length > 0 ? { tags } : {}),
    ...(attributes ? { attributes } : {}),
  };
}

export async function GET() {
  const { admin, config, missing, error } = tryGetAdmin();

  if (!admin) {
    return NextResponse.json({
      configured: false,
      schedulerConfigured: false,
      missing,
      error,
      broadcasts: [],
      templates: [],
      tags: [],
      identities: [],
    });
  }

  const [broadcastsRes, templatesRes, tagsRes, sesRes] = await Promise.allSettled([
    admin.broadcasts.list(50),
    admin.templates.list(),
    admin.tags.listAll(),
    admin.system.sesStatus(),
  ]);

  const warnings: string[] = [];
  const broadcasts =
    broadcastsRes.status === "fulfilled"
      ? broadcastsRes.value
      : (warnings.push(
          `Broadcasts: ${broadcastsRes.reason instanceof Error ? broadcastsRes.reason.message : String(broadcastsRes.reason)}`,
        ),
        []);
  const templates =
    templatesRes.status === "fulfilled"
      ? templatesRes.value
      : (warnings.push(
          `Templates: ${templatesRes.reason instanceof Error ? templatesRes.reason.message : String(templatesRes.reason)}`,
        ),
        []);
  const tags =
    tagsRes.status === "fulfilled"
      ? tagsRes.value
      : (warnings.push(
          `Tags: ${tagsRes.reason instanceof Error ? tagsRes.reason.message : String(tagsRes.reason)}`,
        ),
        []);
  const identities = sesRes.status === "fulfilled" ? sesRes.value.identities : [];

  return NextResponse.json({
    configured: true,
    schedulerConfigured: Boolean(config.schedulerRoleArn),
    broadcasts,
    templates,
    tags,
    identities,
    ...(warnings.length > 0 ? { warnings } : {}),
  });
}

export async function POST(request: Request) {
  const { admin, error } = tryGetAdmin();
  if (!admin) {
    return NextResponse.json({ error: error ?? "AWS stack is not configured." }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = postBroadcastSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return NextResponse.json(
      {
        error: firstIssue?.message ?? "Invalid broadcast payload.",
        issues: parsed.error.issues,
      },
      { status: 400 },
    );
  }

  const { action, broadcastId, templateKey, subject, sender, filters, scheduledAt } = parsed.data;

  const cleanSender = {
    fromEmail: sender.fromEmail,
    fromName: sender.fromName,
    ...(sender.replyToEmail ? { replyToEmail: sender.replyToEmail } : {}),
  };
  const cleanFilters = sanitizeFilters(filters);

  try {
    if (action === "dry_run") {
      const result = await admin.broadcasts.send({
        broadcastId,
        templateKey,
        subject,
        sender: cleanSender,
        ...(cleanFilters ? { filters: cleanFilters } : {}),
        dryRun: true,
      });
      return NextResponse.json({ action, result });
    }

    if (action === "send") {
      const result = await admin.broadcasts.send({
        broadcastId,
        templateKey,
        subject,
        sender: cleanSender,
        ...(cleanFilters ? { filters: cleanFilters } : {}),
        dryRun: false,
      });
      return NextResponse.json({ action, result });
    }

    if (!scheduledAt) {
      return NextResponse.json(
        { error: "scheduledAt ISO timestamp is required to schedule a broadcast." },
        { status: 400 },
      );
    }

    const scheduledDate = new Date(scheduledAt);
    if (Number.isNaN(scheduledDate.getTime())) {
      return NextResponse.json({ error: "Invalid scheduledAt timestamp." }, { status: 400 });
    }
    if (scheduledDate.getTime() <= Date.now() + 30_000) {
      return NextResponse.json(
        { error: "Scheduled time must be at least 1 minute in the future." },
        { status: 400 },
      );
    }

    const result = await admin.broadcasts.schedule({
      broadcastId,
      templateKey,
      subject,
      sender: cleanSender,
      ...(cleanFilters ? { filters: cleanFilters } : {}),
      scheduledAt: scheduledDate.toISOString(),
    });
    return NextResponse.json({ action, result });
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Failed to process broadcast.",
      },
      { status: 500 },
    );
  }
}
