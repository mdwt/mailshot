import { NextResponse } from "next/server";
import { z } from "zod";
import type { BroadcastFilters } from "@mailshot/shared";
import { formatFriendlyError, toFriendlyError } from "@/lib/errors";
import { tryGetAdmin } from "@/lib/studio-context";

export const dynamic = "force-dynamic";

const ALLOWED_STATUSES = new Set(["all", "sent", "scheduled", "cancelled"] as const);
type BroadcastStatusFilter = "all" | "sent" | "scheduled" | "cancelled";

function parseStatusFilter(raw: string | null): BroadcastStatusFilter {
  if (raw && ALLOWED_STATUSES.has(raw as BroadcastStatusFilter)) {
    return raw as BroadcastStatusFilter;
  }
  return "all";
}

function parseLimit(raw: string | null): number {
  if (!raw) return 20;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 1) return 20;
  return Math.min(parsed, 100);
}

function errorResponse(err: unknown, context: string, status = 500) {
  const friendly = toFriendlyError(err, context);
  return NextResponse.json(
    {
      title: friendly.title,
      error: friendly.message,
      ...(friendly.action ? { action: friendly.action } : {}),
    },
    { status },
  );
}

const senderSchema = z.object({
  fromEmail: z.string().trim().email("Enter a valid sender email address."),
  fromName: z.string().trim().min(1, "Enter a sender name."),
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
  templateKey: z.string().trim().min(1, "Choose an email template."),
  subject: z.string().trim().min(1, "Enter a subject line."),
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

export async function GET(request: Request) {
  const url = new URL(request.url);
  const q = url.searchParams.get("q")?.trim() ?? "";
  const status = parseStatusFilter(url.searchParams.get("status"));
  const limit = parseLimit(url.searchParams.get("limit"));
  const cursor = url.searchParams.get("cursor")?.trim() || undefined;
  const includeMeta = url.searchParams.get("includeMeta") === "1";

  const { admin, config, missing, error } = tryGetAdmin();

  if (!admin) {
    return NextResponse.json({
      configured: false,
      schedulerConfigured: false,
      missing,
      error: error ? formatFriendlyError(error, "connect to AWS") : undefined,
      broadcasts: [],
      nextCursor: undefined,
      pageSize: limit,
      ...(includeMeta ? { templates: [], tags: [], identities: [] } : {}),
    });
  }

  try {
    if (!includeMeta) {
      const page = await admin.broadcasts.listPage({
        limit,
        cursor,
        query: q || undefined,
        status,
      });

      return NextResponse.json({
        configured: true,
        schedulerConfigured: Boolean(config.schedulerRoleArn),
        broadcasts: page.items,
        nextCursor: page.nextCursor,
        pageSize: limit,
      });
    }

    const [pageRes, templatesRes, tagsRes, identitiesRes] = await Promise.allSettled([
      admin.broadcasts.listPage({
        limit,
        cursor,
        query: q || undefined,
        status,
      }),
      admin.templates.list(),
      admin.tags.listAll(),
      admin.system.listSesIdentitiesPage({ status: "verified", pageSize: 25 }),
    ]);

    if (pageRes.status === "rejected") {
      return errorResponse(pageRes.reason, "load broadcasts", 500);
    }

    const warnings: string[] = [];
    const templates =
      templatesRes.status === "fulfilled"
        ? templatesRes.value
        : (warnings.push(formatFriendlyError(templatesRes.reason, "load templates")), []);
    const tags =
      tagsRes.status === "fulfilled"
        ? tagsRes.value
        : (warnings.push(formatFriendlyError(tagsRes.reason, "load subscriber tags")), []);
    const identities = identitiesRes.status === "fulfilled" ? identitiesRes.value.items : [];

    return NextResponse.json({
      configured: true,
      schedulerConfigured: Boolean(config.schedulerRoleArn),
      broadcasts: pageRes.value.items,
      nextCursor: pageRes.value.nextCursor,
      pageSize: limit,
      templates,
      tags,
      identities,
      ...(warnings.length > 0 ? { warnings } : {}),
    });
  } catch (err) {
    return errorResponse(err, "load broadcasts", 500);
  }
}

export async function POST(request: Request) {
  const { admin, error } = tryGetAdmin();
  if (!admin) {
    return errorResponse(error ?? "AWS stack is not configured.", "send a broadcast", 400);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse("Invalid request body.", "process the broadcast", 400);
  }

  const parsed = postBroadcastSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return NextResponse.json(
      {
        title: "Check broadcast details",
        error: firstIssue?.message ?? "Please complete all required broadcast fields.",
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
      return errorResponse(
        "Choose a valid date and time before scheduling a broadcast.",
        "schedule the broadcast",
        400,
      );
    }

    const scheduledDate = new Date(scheduledAt);
    if (Number.isNaN(scheduledDate.getTime())) {
      return errorResponse("The selected schedule time is invalid.", "schedule the broadcast", 400);
    }
    if (scheduledDate.getTime() <= Date.now() + 30_000) {
      return errorResponse(
        "Scheduled time must be at least 1 minute in the future.",
        "schedule the broadcast",
        400,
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
    const context =
      action === "dry_run"
        ? "preview the broadcast audience"
        : action === "schedule"
          ? "schedule the broadcast"
          : "send the broadcast";
    return errorResponse(err, context, 500);
  }
}
