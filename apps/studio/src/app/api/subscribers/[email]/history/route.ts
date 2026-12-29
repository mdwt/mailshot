import { NextResponse } from "next/server";
import type { EmailEventType } from "@mailshot/shared";
import { toFriendlyError } from "@/lib/errors";
import { tryGetAdmin } from "@/lib/studio-context";

export const dynamic = "force-dynamic";

const VALID_EVENT_TYPES = new Set<EmailEventType>([
  "delivery",
  "open",
  "click",
  "bounce",
  "complaint",
  "reply",
  "unsubscribe",
]);

function decodeEmailParam(rawEmail: string): string {
  try {
    return decodeURIComponent(rawEmail).trim().toLowerCase();
  } catch {
    return rawEmail.trim().toLowerCase();
  }
}

function parseLimit(raw: string | null, fallback = 20, max = 100): number {
  const parsed = Number.parseInt(raw ?? String(fallback), 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(1, Math.min(parsed, max));
}

function parseEventType(raw: string | null): EmailEventType | undefined {
  const normalized = raw?.trim().toLowerCase();
  if (normalized && VALID_EVENT_TYPES.has(normalized as EmailEventType)) {
    return normalized as EmailEventType;
  }
  return undefined;
}

export async function GET(request: Request, context: { params: Promise<{ email: string }> }) {
  const { admin, error } = tryGetAdmin();
  if (!admin) {
    return NextResponse.json(
      {
        title: "AWS stack not configured",
        error: error ?? "Connect your AWS stack in Settings to view subscriber history.",
        action: "Open Settings to configure your stack.",
      },
      { status: 400 },
    );
  }

  const { email: rawEmail } = await context.params;
  const email = decodeEmailParam(rawEmail);

  const { searchParams } = new URL(request.url);
  const tab = searchParams.get("tab") === "sent" ? "sent" : "events";
  const limit = parseLimit(searchParams.get("limit"), 20, 100);
  const cursor = searchParams.get("cursor")?.trim() || undefined;
  const eventType = parseEventType(searchParams.get("eventType"));

  try {
    if (tab === "sent") {
      const page = await admin.subscribers.getSendLogPage(email, {
        limit,
        cursor,
      });
      return NextResponse.json({
        items: page.items,
        nextCursor: page.nextCursor,
        pageSize: limit,
      });
    }

    const page = await admin.engagement.getSubscriberEventsPage(email, {
      eventType,
      limit,
      cursor,
    });
    return NextResponse.json({
      items: page.items,
      nextCursor: page.nextCursor,
      pageSize: limit,
    });
  } catch (err) {
    const friendly = toFriendlyError(err, "load subscriber history");
    return NextResponse.json(
      {
        items: [],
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
