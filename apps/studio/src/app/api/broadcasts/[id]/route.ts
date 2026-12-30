import { NextResponse } from "next/server";
import { toFriendlyError } from "@/lib/errors";
import { tryGetAdmin } from "@/lib/studio-context";

export const dynamic = "force-dynamic";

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

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { admin, error } = tryGetAdmin();
  if (!admin) {
    return errorResponse(error ?? "AWS stack is not configured.", "load campaign details", 400);
  }

  const { id } = await context.params;
  const broadcastId = decodeURIComponent(id);

  try {
    const [broadcast, funnel] = await Promise.all([
      admin.broadcasts.get(broadcastId),
      admin.engagement.getSequenceFunnel(broadcastId),
    ]);

    if (!broadcast) {
      return errorResponse(
        `Broadcast "${broadcastId}" could not be found.`,
        "load campaign details",
        404,
      );
    }

    return NextResponse.json({ broadcast, funnel });
  } catch (err) {
    return errorResponse(err, "load campaign details", 500);
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { admin, error } = tryGetAdmin();
  if (!admin) {
    return errorResponse(
      error ?? "AWS stack is not configured.",
      "cancel the scheduled broadcast",
      400,
    );
  }

  const { id } = await context.params;
  const broadcastId = decodeURIComponent(id);

  try {
    const result = await admin.broadcasts.cancelScheduled(broadcastId);
    return NextResponse.json(result);
  } catch (err) {
    return errorResponse(err, "cancel the scheduled broadcast", 500);
  }
}
