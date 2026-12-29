import { NextResponse } from "next/server";
import { z } from "zod";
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

const stopExecutionSchema = z.object({
  email: z.string().email("A valid subscriber email is required."),
  executionArn: z.string().min(1, "Execution ARN is required."),
});

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const { admin, error } = tryGetAdmin();

  if (!admin) {
    return errorResponse(
      error ?? "AWS stack is not configured.",
      "stop the workflow execution",
      400,
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse("Invalid request payload.", "stop the workflow execution", 400);
  }

  const parsed = stopExecutionSchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse(
      parsed.error.issues[0]?.message ?? "Invalid stop execution request.",
      "stop the workflow execution",
      400,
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
    return errorResponse(err, "stop the workflow execution", 500);
  }
}
