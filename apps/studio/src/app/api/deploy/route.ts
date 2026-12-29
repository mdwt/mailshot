import { NextResponse } from "next/server";
import { z } from "zod";
import { runProjectCommand, type ProjectCommandStep } from "@/lib/local-project";
import { getProjectDir, getStudioMode, tryGetAdmin } from "@/lib/studio-context";

export const dynamic = "force-dynamic";

const deployPostSchema = z.object({
  step: z.enum(["validate", "build", "diff", "deploy", "teardown"]),
  confirmStackName: z.string().optional(),
});

export async function GET() {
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
}

export async function POST(request: Request) {
  const mode = getStudioMode();
  const projectDir = getProjectDir();

  if (mode !== "local" || !projectDir) {
    return NextResponse.json(
      {
        error:
          "Infrastructure deploy commands are only enabled when running Mailshot Studio locally.",
      },
      { status: 403 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = deployPostSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid deploy step." }, { status: 400 });
  }

  const { step, confirmStackName } = parsed.data;
  const { config } = tryGetAdmin();
  const stackName = config.stackName ?? "";

  if (step === "teardown") {
    if (!stackName) {
      return NextResponse.json(
        { error: "STACK_NAME is not configured. Cannot confirm teardown." },
        { status: 400 },
      );
    }
    if (confirmStackName !== stackName) {
      return NextResponse.json(
        {
          error: `Type the exact stack name "${stackName}" to confirm teardown.`,
        },
        { status: 400 },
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
    return NextResponse.json(
      {
        ok: false,
        exitCode: 1,
        step,
        error: err instanceof Error ? err.message : "Failed to execute project command.",
      },
      { status: 500 },
    );
  }
}
