import { NextResponse } from "next/server";
import { z } from "zod";
import type { SequenceDefinition, SequenceStatsCounters, SequenceStep } from "@mailshot/shared";
import type { SequenceInfo } from "@mailshot/sdk/admin";
import { formatFriendlyError, toFriendlyError } from "@/lib/errors";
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
  SequencesListSummary,
  SequencesStatusFilter,
} from "@/components/sequences/types";

export const dynamic = "force-dynamic";

const EMPTY_COUNTERS: SequenceStatsCounters = {
  deliveryCount: 0,
  openCount: 0,
  clickCount: 0,
  bounceCount: 0,
  complaintCount: 0,
};

const ALLOWED_STATUSES = new Set<SequencesStatusFilter>(["all", "deployed", "draft"]);

function parseStatusFilter(raw: string | null): SequencesStatusFilter {
  if (raw && ALLOWED_STATUSES.has(raw as SequencesStatusFilter)) {
    return raw as SequencesStatusFilter;
  }
  return "all";
}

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

function computeSummary(allSequences: SequenceListItem[]): SequencesListSummary {
  let deployedCount = 0;
  let draftCount = 0;
  let activeSubscribers = 0;
  let totalDelivered = 0;
  let totalOpens = 0;

  for (const seq of allSequences) {
    if (seq.status === "local-only") {
      draftCount++;
    } else {
      deployedCount++;
    }
    activeSubscribers += seq.activeExecutionCount;
    totalDelivered += seq.counters.deliveryCount;
    totalOpens += seq.counters.openCount;
  }

  return {
    totalWorkflows: allSequences.length,
    deployedCount,
    draftCount,
    activeSubscribers,
    totalDelivered,
    avgOpenRate: totalDelivered > 0 ? totalOpens / totalDelivered : 0,
  };
}

function matchesSequenceFilter(
  seq: SequenceListItem,
  query: string,
  status: SequencesStatusFilter,
): boolean {
  if (status === "deployed" && seq.status === "local-only") {
    return false;
  }
  if (status === "draft" && seq.status !== "local-only") {
    return false;
  }
  if (query) {
    const haystack = [
      seq.id,
      seq.triggerDetailType ?? "",
      seq.sender?.fromName ?? "",
      seq.sender?.fromEmail ?? "",
    ]
      .join(" ")
      .toLowerCase();
    if (!haystack.includes(query)) {
      return false;
    }
  }
  return true;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const query = url.searchParams.get("q")?.trim().toLowerCase() ?? "";
  const statusFilter = parseStatusFilter(url.searchParams.get("status"));

  const mode = getStudioMode();
  const projectDir = getProjectDir();
  const { admin, error: configError } = tryGetAdmin();

  let awsError = configError ? formatFriendlyError(configError, "connect to AWS") : undefined;

  const [localEntries, deployedEntries] = await Promise.all([
    projectDir ? listLocalSequences(projectDir) : Promise.resolve<LocalSequenceEntry[]>([]),
    admin
      ? admin.sequences.list().catch((err: unknown) => {
          awsError = formatFriendlyError(err, "load deployed workflows");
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

  const allSequences: SequenceListItem[] = allIds.map((id) => {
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

  const summary = computeSummary(allSequences);
  const sequences = allSequences.filter((seq) => matchesSequenceFilter(seq, query, statusFilter));

  const payload: SequencesListResponse = {
    mode,
    awsConfigured: admin !== null,
    awsError,
    sequences,
    summary,
  };

  return NextResponse.json(payload);
}

export async function POST(request: Request) {
  const mode = getStudioMode();
  const projectDir = getProjectDir();

  if (mode === "cloud" || !projectDir) {
    return errorResponse(
      "Creating workflows is only available in local mode.",
      "create the workflow",
      400,
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse("Invalid request payload.", "create the workflow", 400);
  }

  const parsed = createSequenceBodySchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse(
      parsed.error.issues[0]?.message ?? "Please review the workflow fields.",
      "create the workflow",
      400,
    );
  }

  const id = parsed.data.id.trim();
  if (!isValidSequenceId(id)) {
    return errorResponse(
      "Workflow ID must be lowercase kebab-case (letters, numbers, and single hyphens, e.g. trial-onboarding).",
      "create the workflow",
      400,
    );
  }

  const existing = await listLocalSequences(projectDir);
  if (existing.some((entry) => entry.id === id || entry.dir === id)) {
    return errorResponse(
      `Workflow "${id}" already exists in sequences/.`,
      "create the workflow",
      409,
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
    return errorResponse(err, "save the workflow configuration", 500);
  }
}
