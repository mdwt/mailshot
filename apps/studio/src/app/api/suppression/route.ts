import { NextResponse } from "next/server";
import { toFriendlyError } from "@/lib/errors";
import { tryGetAdmin } from "@/lib/studio-context";

export const dynamic = "force-dynamic";

function parseLimit(raw: string | null, fallback = 25, max = 100): number {
  const parsed = Number.parseInt(raw ?? String(fallback), 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(1, Math.min(parsed, max));
}

function parseReason(raw: string | null): string | undefined {
  const normalized = raw?.trim().toLowerCase();
  if (normalized === "bounce" || normalized === "complaint") {
    return normalized;
  }
  return undefined;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get("q")?.trim() || undefined;
  const reason = parseReason(searchParams.get("reason"));
  const limit = parseLimit(searchParams.get("limit"), 25, 100);
  const cursor = searchParams.get("cursor")?.trim() || undefined;

  const { admin, missing, error } = tryGetAdmin();
  if (!admin) {
    return NextResponse.json({
      configured: false,
      missing,
      error,
      suppressions: [],
      nextCursor: null,
      pageSize: limit,
    });
  }

  try {
    const page = await admin.suppression.listPage({
      limit,
      cursor,
      query,
      reason,
    });
    return NextResponse.json({
      configured: true,
      suppressions: page.items,
      nextCursor: page.nextCursor,
      pageSize: limit,
    });
  } catch (err) {
    const friendly = toFriendlyError(err, "load the suppression list");
    return NextResponse.json(
      {
        configured: true,
        suppressions: [],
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

export async function DELETE(request: Request) {
  const { admin, error } = tryGetAdmin();
  if (!admin) {
    return NextResponse.json(
      {
        title: "AWS stack not configured",
        error: error ?? "Connect your AWS stack in Settings before managing suppression.",
        action: "Open Settings to configure your stack.",
      },
      { status: 400 },
    );
  }

  const { searchParams } = new URL(request.url);
  let email = searchParams.get("email")?.trim().toLowerCase() ?? "";

  if (!email) {
    try {
      const body = (await request.json()) as { email?: string };
      email = body.email?.trim().toLowerCase() ?? "";
    } catch {
      // Ignore empty body
    }
  }

  if (!email) {
    return NextResponse.json(
      {
        title: "Email address required",
        error: "Provide an email address to remove from the suppression list.",
      },
      { status: 400 },
    );
  }

  try {
    const result = await admin.suppression.remove(email);
    return NextResponse.json({ ...result, email });
  } catch (err) {
    const friendly = toFriendlyError(err, "remove this suppression record");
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
