import { NextResponse } from "next/server";
import { decodeRouteParam, errorJson } from "@/lib/api-helpers";
import { tryGetAdmin } from "@/lib/studio-context";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { admin, error } = tryGetAdmin();
  if (!admin) {
    return errorJson(error ?? "AWS stack is not configured.", "load campaign details", 400);
  }

  const { id } = await context.params;
  const broadcastId = decodeRouteParam(id);
  if (!broadcastId) {
    return errorJson("Invalid broadcast identifier.", "load campaign details", 400);
  }

  try {
    const [broadcast, funnel] = await Promise.all([
      admin.broadcasts.get(broadcastId),
      admin.engagement.getSequenceFunnel(broadcastId),
    ]);

    if (!broadcast) {
      return errorJson(
        `Broadcast "${broadcastId}" could not be found.`,
        "load campaign details",
        404,
      );
    }

    return NextResponse.json({ broadcast, funnel });
  } catch (err) {
    return errorJson(err, "load campaign details", 500);
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { admin, error } = tryGetAdmin();
  if (!admin) {
    return errorJson(
      error ?? "AWS stack is not configured.",
      "cancel the scheduled broadcast",
      400,
    );
  }

  const { id } = await context.params;
  const broadcastId = decodeRouteParam(id);
  if (!broadcastId) {
    return errorJson("Invalid broadcast identifier.", "cancel the scheduled broadcast", 400);
  }

  try {
    const result = await admin.broadcasts.cancelScheduled(broadcastId);
    return NextResponse.json(result);
  } catch (err) {
    return errorJson(err, "cancel the scheduled broadcast", 500);
  }
}
