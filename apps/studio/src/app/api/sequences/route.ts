import { NextResponse } from "next/server";
import { z } from "zod";
import type { SequenceDefinition, SequenceStatsCounters, SequenceStep } from "@mailshot/shared";
import type { SequenceInfo } from "@mailshot/sdk/admin";
import {
  listLocalSequences,
  saveLocalSequence,
  type LocalSequenceEntry,
} from "@/lib/local-project";
import { getProjectDir, getStudioMode, tryGetAdmin } from "@/lib/studio-context";
import { countSequenceSteps, isValidSequenceId } from "@/components/sequences/sequence-helpers";
import type {
  SequenceDeployStatus,
  SequenceListItem,
  SequencesListResponse,
} from "@/components/sequences/types";

export const dynamic = "force-dynamic";

const EMPTY_COUNTERS: SequenceStatsCounters = {
  deliveryCount: 0,
  openCount: 0,
  clickCount: 0,
  bounceCount: 0,
  complaintCount: 0,
};

const subscriberMappingSchema = z.object({
  email: z.string().min(1),
  firstName: z.string().min(1),
  attributes: z.string().optional(),
});

const senderSchema = z.object({
  fromEmail: z.string().min(1, "From email is required."),
  fromName: z.string().min(1, "From name is required."),
  replyToEmail: z.string().optional(),
  captureReplies: z.boolean().optional(),
  forwardRepliesTo: z.string().optional(),
  listUnsubscribe: z.boolean().optional(),
});

const sendVariantSchema = z.object({
  templateKey: z.string().min(1),
  subject: z.string(),
});

const stepSchema: z.ZodType<SequenceStep> = z.lazy(() =>
  z.discriminatedUnion("type", [
    z.object({
      type: z.literal("send"),
      templateKey: z.string().optional(),
      subject: z.string().optional(),
      variants: z.array(sendVariantSchema).optional(),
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
    detailType: z.string().min(1, "Trigger detailType is required."),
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

const createSequenceBodySchema = z.object({
  id: z.string().min(1),
  definition: sequenceDefinitionSchema,
});

export async function GET() {
  const mode = getStudioMode();
  const projectDir = getProjectDir();
  const { admin, error: configError } = tryGetAdmin();

  let awsError = configError;

  const [localEntries, deployedEntries] = await Promise.all([
    projectDir ? listLocalSequences(projectDir) : Promise.resolve<LocalSequenceEntry[]>([]),
    admin
      ? admin.sequences.list().catch((err: unknown) => {
          awsError =
            err instanceof Error ? err.message : "Failed to load deployed workflows from AWS.";
          return [] as SequenceInfo[];
        })
      : Promise.resolve<SequenceInfo[]>([]),
  ]);

  const localById = new Map<string, LocalSequenceEntry>();
  for (const entry of localEntries) {
    localById.set(entry.id, entry);
  }

  const deployedById = new Map<string, SequenceInfo>();
  for (const info of deployedEntries) {
    deployedById.set(info.sequenceId, info);
  }

  const allIds = [...new Set([...localById.keys(), ...deployedById.keys()])].sort((a, b) =>
    a.localeCompare(b),
  );

  const sequences: SequenceListItem[] = allIds.map((id) => {
    const local = localById.get(id);
    const deployed = deployedById.get(id);

    const status: SequenceDeployStatus =
      local && deployed ? "deployed" : local ? "local-only" : "deployed-only";

    const def = local?.definition ?? null;

    const templateSet = new Set<string>([
      ...(deployed?.templateKeys ?? []),
      ...(local?.templates.map((t) => t.key) ?? []),
    ]);

    return {
      id,
      dir: local?.dir,
      status,
      transactional: Boolean(def?.transactional),
      captureReplies: Boolean(def?.sender.captureReplies),
      triggerDetailType: def?.trigger.detailType,
      sender: def
        ? {
            fromName: def.sender.fromName,
            fromEmail: def.sender.fromEmail,
          }
        : undefined,
      stepCount: def ? countSequenceSteps(def.steps) : null,
      templateCount: templateSet.size,
      activeExecutionCount: deployed?.activeExecutionCount ?? 0,
      counters: deployed?.counters ?? EMPTY_COUNTERS,
      stateMachineArn: deployed?.stateMachineArn,
      canonical: local?.canonical,
      localError: local?.error,
    };
  });

  const payload: SequencesListResponse = {
    mode,
    awsConfigured: admin !== null,
    awsError,
    sequences,
  };

  return NextResponse.json(payload);
}

export async function POST(request: Request) {
  const mode = getStudioMode();
  const projectDir = getProjectDir();

  if (mode === "cloud" || !projectDir) {
    return NextResponse.json(
      { error: "Creating workflows is only available in local mode." },
      { status: 400 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = createSequenceBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid workflow definition." },
      { status: 400 },
    );
  }

  const id = parsed.data.id.trim();
  if (!isValidSequenceId(id)) {
    return NextResponse.json(
      {
        error:
          "Workflow ID must be lowercase kebab-case (letters, numbers, and single hyphens, e.g. trial-onboarding).",
      },
      { status: 400 },
    );
  }

  const existing = await listLocalSequences(projectDir);
  if (existing.some((entry) => entry.id === id || entry.dir === id)) {
    return NextResponse.json(
      { error: `Workflow "${id}" already exists in sequences/.` },
      { status: 409 },
    );
  }

  const definition: SequenceDefinition = {
    ...parsed.data.definition,
    id,
  };

  try {
    const saved = saveLocalSequence(projectDir, id, definition);
    return NextResponse.json(
      {
        id,
        dir: id,
        configPath: saved.configPath,
        source: saved.source,
        definition,
      },
      { status: 201 },
    );
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Failed to save workflow configuration.",
      },
      { status: 500 },
    );
  }
}
