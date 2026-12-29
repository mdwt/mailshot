import { NextResponse } from "next/server";
import { toFriendlyError } from "@/lib/errors";
import { tryGetAdmin } from "@/lib/studio-context";

export const dynamic = "force-dynamic";

export async function GET() {
  const { admin, missing, error } = tryGetAdmin();
  if (!admin) {
    const friendly = error ? toFriendlyError(error, "load tags") : null;
    return NextResponse.json({
      configured: false,
      missing,
      error: friendly?.message,
      title: friendly?.title,
      action: friendly?.action,
      tags: [],
    });
  }

  try {
    const tags = await admin.tags.listAll();
    return NextResponse.json({ configured: true, tags });
  } catch (err) {
    const friendly = toFriendlyError(err, "load tags");
    return NextResponse.json(
      {
        configured: true,
        tags: [],
        title: friendly.title,
        error: friendly.message,
        action: friendly.action,
      },
      { status: 500 },
    );
  }
}
