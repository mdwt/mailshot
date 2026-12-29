import { NextResponse } from "next/server";
import { z } from "zod";
import { tryGetAdmin } from "@/lib/studio-context";

export const dynamic = "force-dynamic";

const subscriberSchema = z.object({
  email: z.string().trim().email("Valid email address is required."),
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

export async function GET(request: Request) {
  const { admin, missing, error } = tryGetAdmin();
  if (!admin) {
    return NextResponse.json({
      configured: false,
      missing,
      error,
      subscribers: [],
    });
  }

  const { searchParams } = new URL(request.url);
  const emailParam = searchParams.get("email")?.trim().toLowerCase();
  const tagParam = searchParams.get("tag")?.trim();
  const statusParam = parseStatus(searchParams.get("status"));
  const limitRaw = Number.parseInt(searchParams.get("limit") ?? "50", 10);
  const limit = Number.isFinite(limitRaw) ? Math.max(1, Math.min(limitRaw, 200)) : 50;

  try {
    if (emailParam) {
      const detail = await admin.subscribers.get(emailParam);
      return NextResponse.json({
        configured: true,
        subscribers: detail.profile ? [detail.profile] : [],
        exactLookup: true,
      });
    }

    if (tagParam) {
      let subscribers = await admin.subscribers.listByTag(tagParam, limit);
      if (statusParam === "active") {
        subscribers = subscribers.filter((s) => !s.unsubscribed && !s.suppressed);
      } else if (statusParam === "unsubscribed") {
        subscribers = subscribers.filter((s) => s.unsubscribed);
      } else if (statusParam === "suppressed") {
        subscribers = subscribers.filter((s) => s.suppressed);
      }
      return NextResponse.json({
        configured: true,
        subscribers,
      });
    }

    const subscribers = await admin.subscribers.list(statusParam, limit);
    return NextResponse.json({
      configured: true,
      subscribers,
    });
  } catch (err) {
    return NextResponse.json(
      {
        configured: true,
        subscribers: [],
        error: err instanceof Error ? err.message : "Failed to query subscribers.",
      },
      { status: 500 },
    );
  }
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

  const parsed = postBodySchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return NextResponse.json(
      { error: firstIssue?.message ?? "Invalid subscriber payload." },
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
    return NextResponse.json({ mode: "bulk", ...result });
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Failed to save subscriber(s).",
      },
      { status: 500 },
    );
  }
}
