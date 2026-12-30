import { NextResponse } from "next/server";
import { z } from "zod";
import { decodeRouteParam, errorJson } from "@/lib/api-helpers";
import { tryGetAdmin } from "@/lib/studio-context";

export const dynamic = "force-dynamic";

const stopExecutionSchema = z.object({
  email: z.string().email("A valid subscriber email is required."),
  executionArn: z.string().min(1, "Execution ARN is required."),
});

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id: rawId } = await context.params;
  const id = decodeRouteParam(rawId);
  if (!id) {
    return errorJson("Invalid workflow identifier.", "stop the workflow execution", 400);
  }

  const { admin, error } = tryGetAdmin();

  if (!admin) {
    return errorJson(error ?? "AWS stack is not configured.", "stop the workflow execution", 400);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorJson("Invalid request payload.", "stop the workflow execution", 400);
  }

  const parsed = stopExecutionSchema.safeParse(body);
  if (!parsed.success) {
    return errorJson(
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
    return errorJson(err, "stop the workflow execution", 500);
  }
}
