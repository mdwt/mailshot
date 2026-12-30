import * as fs from "node:fs";
import * as path from "node:path";
import { NextResponse } from "next/server";
import { z } from "zod";
import type { SequenceDefinition, SequenceStep, StepFunnelMetric } from "@mailshot/shared";
import type {
  ExportedSequence,
  FailedExecutionSummary,
  SequenceInfo,
  SequenceSubscriber,
} from "@mailshot/sdk/admin";
import { formatFriendlyError, toFriendlyError } from "@/lib/errors";
import {
  listLocalSequences,
  saveLocalSequence,
  type LocalSequenceEntry,
} from "@/lib/local-project";
import { getProjectDir, getStudioMode, tryGetAdmin } from "@/lib/studio-context";
import type { SequenceDeployStatus, SequenceDetailResponse } from "@/components/sequences/types";

export const dynamic = "force-dynamic";

const SAFE_DIR_REGEX = /^[a-zA-Z0-9._-]+$/;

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

const subscriberMappingSchema = z.object({
  email: z.string().min(1),
  firstName: z.string().min(1),
  attributes: z.string().optional(),
});

const senderSchema = z.object({
  fromEmail: z.string().min(1),
  fromName: z.string().min(1),
  replyToEmail: z.string().optional(),
  captureReplies: z.boolean().optional(),
  forwardRepliesTo: z.string().optional(),
  listUnsubscribe: z.boolean().optional(),
});

const stepSchema: z.ZodType<SequenceStep> = z.lazy(() =>
  z.discriminatedUnion("type", [
    z.object({
      type: z.literal("send"),
      templateKey: z.string().optional(),
      subject: z.string().optional(),
      variants: z
        .array(
          z.object({
            templateKey: z.string(),
            subject: z.string(),
          }),
        )
        .optional(),
    }),
    z.object({
      type: z.literal("wait"),
      days: z.number().nonnegative().optional(),
      hours: z.number().nonnegative().optional(),
      minutes: z.number().nonnegative().optional(),
    }),
    z.object({
      type: z.literal("condition"),
      check: z.enum(["subscriber_field_exists", "subscriber_field_equals", "has_been_sent"]),
      field: z.string().optional(),
      value: z.string().optional(),
      templateKey: z.string().optional(),
      then: z.array(stepSchema),
      else: z.array(stepSchema).optional(),
    }),
    z.object({
      type: z.literal("choice"),
      field: z.string(),
      branches: z.array(
        z.object({
          value: z.string(),
          steps: z.array(stepSchema),
        }),
      ),
      default: z.array(stepSchema).optional(),
    }),
  ]),
);

const sequenceDefinitionSchema = z.object({
  id: z.string().min(1),
  sender: senderSchema,
  transactional: z.boolean().optional(),
  trigger: z.object({
    detailType: z.string().min(1),
    subscriberMapping: subscriberMappingSchema,
  }),
  timeoutMinutes: z.number().positive(),
  steps: z.array(stepSchema),
  events: z
    .array(
      z.object({
        detailType: z.string().min(1),
        templateKey: z.string().min(1),
        subject: z.string(),
        subscriberMapping: subscriberMappingSchema.optional(),
      }),
    )
    .optional(),
  exitOn: z
    .array(
      z.object({
        detailType: z.string().min(1),
        subscriberMapping: subscriberMappingSchema.optional(),
      }),
    )
    .optional(),
});

const putBodySchema = z.object({
  dir: z.string().optional(),
  definition: sequenceDefinitionSchema.optional(),
  source: z.string().optional(),
});

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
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
    return errorResponse(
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
  const { id } = await context.params;
  const mode = getStudioMode();
  const projectDir = getProjectDir();

  if (mode === "cloud" || !projectDir) {
    return errorResponse(
      "Saving workflow changes is only available in local mode.",
      "save workflow changes",
      400,
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse("Invalid request payload.", "save workflow changes", 400);
  }

  const parsed = putBodySchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse(
      parsed.error.issues[0]?.message ?? "Please review the workflow fields.",
      "save workflow changes",
      400,
    );
  }

  const localEntries = await listLocalSequences(projectDir);
  const existing = localEntries.find((entry) => entry.id === id || entry.dir === id);
  const targetDir = (parsed.data.dir ?? existing?.dir ?? id).trim();

  if (!targetDir || targetDir === "." || targetDir === ".." || !SAFE_DIR_REGEX.test(targetDir)) {
    return errorResponse(
      `Invalid sequence directory "${targetDir}".`,
      "save workflow changes",
      400,
    );
  }

  if (parsed.data.definition) {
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
      return errorResponse(err, "save sequence.config.ts", 500);
    }
  }

  if (typeof parsed.data.source === "string") {
    try {
      const dirPath = path.join(projectDir, "sequences", targetDir);
      fs.mkdirSync(dirPath, { recursive: true });
      const configPath = path.join(dirPath, "sequence.config.ts");
      fs.writeFileSync(configPath, parsed.data.source, "utf-8");
      return NextResponse.json({
        ok: true,
        dir: targetDir,
        configPath,
        source: parsed.data.source,
        canonical: false,
      });
    } catch (err) {
      return errorResponse(err, "save sequence.config.ts", 500);
    }
  }

  return errorResponse(
    "Request must include either a workflow definition or source.",
    "save workflow changes",
    400,
  );
}
