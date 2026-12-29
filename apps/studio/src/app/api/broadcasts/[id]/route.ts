import { NextResponse } from "next/server";
import { tryGetAdmin } from "@/lib/studio-context";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { admin, error } = tryGetAdmin();
  if (!admin) {
    return NextResponse.json({ error: error ?? "AWS stack is not configured." }, { status: 400 });
  }

  const { id } = await context.params;
  const broadcastId = decodeURIComponent(id);

  try {
    const [broadcast, funnel] = await Promise.all([
      admin.broadcasts.get(broadcastId),
      admin.engagement.getSequenceFunnel(broadcastId),
    ]);

    if (!broadcast) {
      return NextResponse.json({ error: `Broadcast "${broadcastId}" not found.` }, { status: 404 });
    }

    return NextResponse.json({ broadcast, funnel });
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Failed to load broadcast details.",
      },
      { status: 500 },
    );
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { admin, error } = tryGetAdmin();
  if (!admin) {
    return NextResponse.json({ error: error ?? "AWS stack is not configured." }, { status: 400 });
  }

  const { id } = await context.params;
  const broadcastId = decodeURIComponent(id);

  try {
    const result = await admin.broadcasts.cancelScheduled(broadcastId);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Failed to cancel scheduled broadcast.",
      },
      { status: 500 },
    );
  }
}
