import { NextResponse } from "next/server";
import { z } from "zod";
import { toFriendlyError } from "@/lib/errors";
import { runProjectCommand, type ProjectCommandStep } from "@/lib/local-project";
import { getProjectDir, getStudioMode, tryGetAdmin } from "@/lib/studio-context";

export const dynamic = "force-dynamic";

const deployPostSchema = z.object({
  step: z.enum(["validate", "build", "diff", "deploy", "teardown"]),
  confirmStackName: z.string().optional(),
});

function errorJson(err: unknown, context: string, status: number, extra?: Record<string, unknown>) {
  const friendly = toFriendlyError(err, context);
  return NextResponse.json(
    {
      ...extra,
      title: friendly.title,
      error: friendly.message,
      action: friendly.action,
    },
    { status },
  );
}

export async function GET() {
  try {
    const mode = getStudioMode();
    const projectDir = getProjectDir();
    const { admin, config } = tryGetAdmin();

    return NextResponse.json({
      mode,
      projectDir,
      stackName: config.stackName ?? null,
      region: config.region ?? "us-east-1",
      awsConfigured: admin !== null,
    });
  } catch (err) {
    return errorJson(err, "inspect deploy environment", 500);
  }
}

export async function POST(request: Request) {
  const mode = getStudioMode();
  const projectDir = getProjectDir();

  if (mode !== "local" || !projectDir) {
    return errorJson(
      "Infrastructure deploy commands are only available when running Mailshot Studio locally.",
      "run deploy pipeline",
      403,
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch (err) {
    return errorJson(err, "read deploy request", 400);
  }

  const parsed = deployPostSchema.safeParse(body);
  if (!parsed.success) {
    return errorJson("Choose a valid pipeline step to run.", "run deploy pipeline", 400);
  }

  const { step, confirmStackName } = parsed.data;
  const { config } = tryGetAdmin();
  const stackName = config.stackName ?? "";

  if (step === "teardown") {
    if (!stackName) {
      return errorJson(
        "STACK_NAME is not configured yet, so teardown cannot be confirmed.",
        "teardown stack",
        400,
      );
    }
    if (confirmStackName !== stackName) {
      return errorJson(
        `Type the exact stack name "${stackName}" to confirm teardown.`,
        "teardown stack",
        400,
      );
    }
  }

  try {
    const result = await runProjectCommand(projectDir, step as ProjectCommandStep);
    return NextResponse.json({
      ok: result.ok,
      exitCode: result.exitCode,
      step: result.step,
      command: result.command,
      args: result.args,
      stdout: result.stdout,
      stderr: result.stderr,
      durationMs: result.durationMs,
    });
  } catch (err) {
    return errorJson(err, `run ${step}`, 500, {
      ok: false,
      exitCode: 1,
      step,
    });
  }
}
