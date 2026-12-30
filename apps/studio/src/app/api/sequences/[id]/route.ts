import { NextResponse } from "next/server";
import { z } from "zod";
import type { SequenceDefinition, StepFunnelMetric } from "@mailshot/shared";
import type {
  ExportedSequence,
  FailedExecutionSummary,
  SequenceInfo,
  SequenceSubscriber,
} from "@mailshot/sdk/admin";
import { decodeRouteParam, errorJson } from "@/lib/api-helpers";
import { formatFriendlyError } from "@/lib/errors";
import {
  listLocalSequences,
  saveLocalSequence,
  type LocalSequenceEntry,
} from "@/lib/local-project";
import { sequenceDefinitionSchema } from "@/lib/sequence-schema";
import { getProjectDir, getStudioMode, tryGetAdmin } from "@/lib/studio-context";
import type { SequenceDeployStatus, SequenceDetailResponse } from "@/components/sequences/types";

export const dynamic = "force-dynamic";

const SAFE_DIR_REGEX = /^[a-zA-Z0-9._-]+$/;

const putBodySchema = z
  .object({
    dir: z.string().optional(),
    definition: sequenceDefinitionSchema,
  })
  .strict();

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id: rawId } = await context.params;
  const id = decodeRouteParam(rawId);
  if (!id) {
    return errorJson("Invalid workflow identifier.", "load workflow details", 400);
  }

  const mode = getStudioMode();
  const projectDir = getProjectDir();
  const { admin, error: configError } = tryGetAdmin();

  let awsError = configError ? formatFriendlyError(configError, "connect to AWS") : undefined;
  const warnings: string[] = [];

  const localEntries: LocalSequenceEntry[] = projectDir ? await listLocalSequences(projectDir) : [];
  const local = localEntries.find((entry) => entry.id === id || entry.dir === id) ?? null;

  let deployed: SequenceInfo | null = null;
  let subscribers: SequenceSubscriber[] = [];
  let activeCount = 0;
  let funnel: StepFunnelMetric[] = [];
  let failedExecutions: FailedExecutionSummary[] = [];
  let exported: ExportedSequence | null = null;

  if (admin) {
    const [deployedList, subscribersRes, funnelRes] = await Promise.all([
      admin.sequences.list().catch((err: unknown) => {
        awsError = formatFriendlyError(err, "load deployed workflows");
        return [] as SequenceInfo[];
      }),
      admin.sequences.listSubscribers(id, 100).catch((err: unknown) => {
        warnings.push(formatFriendlyError(err, "load active subscribers"));
        return { sequenceId: id, activeCount: 0, subscribers: [] as SequenceSubscriber[] };
      }),
      admin.engagement.getSequenceFunnel(id).catch((err: unknown) => {
        warnings.push(formatFriendlyError(err, "load funnel metrics"));
        return [] as StepFunnelMetric[];
      }),
    ]);

    deployed = deployedList.find((item) => item.sequenceId === id) ?? null;
    subscribers = subscribersRes.subscribers;
    activeCount = deployed?.activeExecutionCount ?? subscribersRes.activeCount;
    funnel = funnelRes;

    const [failedRes, exportedRes] = await Promise.all([
      deployed?.stateMachineArn
        ? admin.sequences
            .getFailedExecutions(deployed.stateMachineArn, { limit: 50 })
            .catch((err: unknown) => {
              warnings.push(formatFriendlyError(err, "load failed executions"));
              return [] as FailedExecutionSummary[];
            })
        : Promise.resolve<FailedExecutionSummary[]>([]),
      !local?.definition && deployed?.stateMachineArn
        ? admin.sequences
            .export(id)
            .then((res) => {
              if (res.warnings.length > 0) {
                warnings.push(...res.warnings);
              }
              return res;
            })
            .catch((err: unknown) => {
              warnings.push(formatFriendlyError(err, "reconstruct workflow from AWS"));
              return null as ExportedSequence | null;
            })
        : Promise.resolve<ExportedSequence | null>(null),
    ]);

    failedExecutions = failedRes;
    exported = exportedRes;
  }

  if (!local && !deployed && !exported) {
    return errorJson(
      `Workflow "${id}" was not found locally or in AWS.`,
      "load workflow details",
      404,
    );
  }

  const status: SequenceDeployStatus =
    local && deployed ? "deployed" : local ? "local-only" : "deployed-only";

  const definition: SequenceDefinition | null = local?.definition ?? exported?.definition ?? null;

  const payload: SequenceDetailResponse = {
    id,
    mode,
    status,
    awsConfigured: admin !== null,
    awsError,
    local,
    deployed,
    exported,
    definition,
    rawSource: local?.rawSource ?? null,
    canonical: local?.canonical ?? true,
    subscribers,
    activeCount,
    funnel,
    failedExecutions,
    warnings,
  };

  return NextResponse.json(payload);
}

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id: rawId } = await context.params;
  const id = decodeRouteParam(rawId);
  if (!id) {
    return errorJson("Invalid workflow identifier.", "save workflow changes", 400);
  }

  const mode = getStudioMode();
  const projectDir = getProjectDir();

  if (mode === "cloud" || !projectDir) {
    return errorJson(
      "Saving workflow changes is only available in local mode.",
      "save workflow changes",
      400,
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorJson("Invalid request payload.", "save workflow changes", 400);
  }

  if (body && typeof body === "object" && "source" in body) {
    return errorJson(
      "Direct TypeScript source writes are not supported. Submit a structured workflow definition instead.",
      "save workflow changes",
      400,
    );
  }

  const parsed = putBodySchema.safeParse(body);
  if (!parsed.success) {
    return errorJson(
      parsed.error.issues[0]?.message ?? "Please review the workflow fields.",
      "save workflow changes",
      400,
    );
  }

  const localEntries = await listLocalSequences(projectDir);
  const existing = localEntries.find((entry) => entry.id === id || entry.dir === id);
  const targetDir = (parsed.data.dir ?? existing?.dir ?? id).trim();

  if (!targetDir || targetDir === "." || targetDir === ".." || !SAFE_DIR_REGEX.test(targetDir)) {
    return errorJson(`Invalid sequence directory "${targetDir}".`, "save workflow changes", 400);
  }

  const definition: SequenceDefinition = parsed.data.definition;
  try {
    const saved = saveLocalSequence(projectDir, targetDir, definition);
    return NextResponse.json({
      ok: true,
      dir: targetDir,
      configPath: saved.configPath,
      source: saved.source,
      definition,
      canonical: true,
    });
  } catch (err) {
    return errorJson(err, "save sequence.config.ts", 500);
  }
}
