import { NextResponse } from "next/server";
import { z } from "zod";
import { tryGetAdmin } from "@/lib/studio-context";

export const dynamic = "force-dynamic";

const stopExecutionSchema = z.object({
  email: z.string().email("Valid subscriber email is required."),
  executionArn: z.string().min(1, "Execution ARN is required."),
});

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const { admin, error } = tryGetAdmin();

  if (!admin) {
    return NextResponse.json({ error: error ?? "AWS stack is not configured." }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = stopExecutionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid stop execution payload." },
      { status: 400 },
    );
  }

  try {
    const result = await admin.sequences.stopExecution(
      parsed.data.email,
      id,
      parsed.data.executionArn,
    );
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Failed to stop workflow execution.",
      },
      { status: 500 },
    );
  }
}
