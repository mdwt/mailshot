import { NextResponse } from "next/server";
import { z } from "zod";
import { toFriendlyError } from "@/lib/errors";
import { tryGetAdmin } from "@/lib/studio-context";

export const dynamic = "force-dynamic";

const subscriberSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  firstName: z.string().trim().default(""),
  tags: z.array(z.string().trim().min(1)).optional(),
  attributes: z.record(z.string(), z.unknown()).optional(),
});

const postBodySchema = z.union([
  z.object({ subscriber: subscriberSchema }),
  z.object({
    subscribers: z
      .array(
        z.object({
          email: z.string(),
          firstName: z.string().default(""),
          tags: z.array(z.string()).optional(),
          attributes: z.record(z.string(), z.unknown()).optional(),
        }),
      )
      .min(1, "Provide at least one subscriber to import."),
  }),
]);

type StatusFilter = "all" | "active" | "unsubscribed" | "suppressed";

function parseStatus(raw: string | null): StatusFilter {
  if (raw === "active" || raw === "unsubscribed" || raw === "suppressed") {
    return raw;
  }
  return "all";
}

function parseLimit(raw: string | null, fallback = 25, max = 100): number {
  const parsed = Number.parseInt(raw ?? String(fallback), 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(1, Math.min(parsed, max));
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const qParam = (searchParams.get("q") ?? searchParams.get("email") ?? "").trim();
  const tagParam = searchParams.get("tag")?.trim() || undefined;
  const statusParam = parseStatus(searchParams.get("status"));
  const limit = parseLimit(searchParams.get("limit"), 25, 100);
  const cursorParam = searchParams.get("cursor")?.trim() || undefined;

  const { admin, missing, error } = tryGetAdmin();
  if (!admin) {
    return NextResponse.json({
      configured: false,
      missing,
      error,
      subscribers: [],
      nextCursor: null,
      pageSize: limit,
    });
  }

  try {
    const page = await admin.subscribers.listPage({
      status: statusParam,
      tag: tagParam,
      query: qParam || undefined,
      limit,
      cursor: cursorParam,
    });

    return NextResponse.json({
      configured: true,
      subscribers: page.items,
      nextCursor: page.nextCursor,
      pageSize: limit,
    });
  } catch (err) {
    const friendly = toFriendlyError(err, "load subscribers");
    return NextResponse.json(
      {
        configured: true,
        subscribers: [],
        nextCursor: null,
        pageSize: limit,
        error: friendly.message,
        title: friendly.title,
        action: friendly.action,
      },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const { admin, error } = tryGetAdmin();
  if (!admin) {
    return NextResponse.json(
      {
        title: "AWS stack not configured",
        error: error ?? "Connect your AWS stack in Settings before managing subscribers.",
        action: "Open Settings to configure your stack.",
      },
      { status: 400 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      {
        title: "Invalid request",
        error: "The submitted subscriber details could not be read.",
      },
      { status: 400 },
    );
  }

  const parsed = postBodySchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return NextResponse.json(
      {
        title: "Check subscriber details",
        error: firstIssue?.message ?? "One or more subscriber fields are invalid.",
      },
      { status: 400 },
    );
  }

  try {
    if ("subscriber" in parsed.data) {
      const sub = parsed.data.subscriber;
      const normalized = {
        ...sub,
        email: sub.email.trim().toLowerCase(),
        firstName: sub.firstName.trim(),
      };
      const result = await admin.subscribers.upsert(normalized);
      return NextResponse.json({ mode: "single", ...result, email: normalized.email });
    }

    const result = await admin.subscribers.bulkImport(parsed.data.subscribers);
    const sanitizedFailed = result.failed.map((entry) => ({
      email: entry.email,
      error: toFriendlyError(entry.error, "import this contact").message,
    }));
    return NextResponse.json({
      mode: "bulk",
      imported: result.imported,
      failed: sanitizedFailed,
    });
  } catch (err) {
    const context = "subscriber" in parsed.data ? "save this subscriber" : "import subscribers";
    const friendly = toFriendlyError(err, context);
    return NextResponse.json(
      {
        error: friendly.message,
        title: friendly.title,
        action: friendly.action,
      },
      { status: 500 },
    );
  }
}
