import { NextResponse } from "next/server";
import { tryGetAdmin } from "@/lib/studio-context";

export const dynamic = "force-dynamic";

export async function GET() {
  const { admin, missing, error } = tryGetAdmin();
  if (!admin) {
    return NextResponse.json({
      configured: false,
      missing,
      error,
      tags: [],
    });
  }

  try {
    const tags = await admin.tags.listAll();
    return NextResponse.json({ configured: true, tags });
  } catch (err) {
    return NextResponse.json(
      {
        configured: true,
        tags: [],
        error: err instanceof Error ? err.message : "Failed to load tags.",
      },
      { status: 500 },
    );
  }
}
