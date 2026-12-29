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
      suppressions: [],
    });
  }

  try {
    const suppressions = await admin.suppression.list(100);
    return NextResponse.json({ configured: true, suppressions });
  } catch (err) {
    return NextResponse.json(
      {
        configured: true,
        suppressions: [],
        error: err instanceof Error ? err.message : "Failed to load suppression list.",
      },
      { status: 500 },
    );
  }
}

export async function DELETE(request: Request) {
  const { admin, error } = tryGetAdmin();
  if (!admin) {
    return NextResponse.json({ error: error ?? "AWS stack is not configured." }, { status: 400 });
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
      { error: "Email address is required to remove suppression." },
      { status: 400 },
    );
  }

  try {
    const result = await admin.suppression.remove(email);
    return NextResponse.json({ ...result, email });
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Failed to remove suppression.",
      },
      { status: 500 },
    );
  }
}
