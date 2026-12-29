import type { Metadata } from "next";
import type { SequenceStatsCounters } from "@mailshot/shared";
import type { SequenceInfo } from "@mailshot/sdk/admin";
import { formatFriendlyError } from "@/lib/errors";
import { listLocalSequences, type LocalSequenceEntry } from "@/lib/local-project";
import { getProjectDir, getStudioMode, tryGetAdmin } from "@/lib/studio-context";
import { countSequenceSteps } from "@/components/sequences/sequence-helpers";
import { SequencesListClient } from "@/components/sequences/sequences-list-client";
import type {
  SequenceDeployStatus,
  SequenceListItem,
  SequencesListResponse,
  SequencesListSummary,
} from "@/components/sequences/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Workflows",
};

const EMPTY_COUNTERS: SequenceStatsCounters = {
  deliveryCount: 0,
  openCount: 0,
  clickCount: 0,
  bounceCount: 0,
  complaintCount: 0,
};

async function loadSequences(): Promise<SequencesListResponse> {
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

  let deployedCount = 0;
  let draftCount = 0;
  let activeSubscribers = 0;
  let totalDelivered = 0;
  let totalOpens = 0;
  for (const seq of sequences) {
    if (seq.status === "local-only") draftCount++;
    else deployedCount++;
    activeSubscribers += seq.activeExecutionCount;
    totalDelivered += seq.counters.deliveryCount;
    totalOpens += seq.counters.openCount;
  }

  const summary: SequencesListSummary = {
    totalWorkflows: sequences.length,
    deployedCount,
    draftCount,
    activeSubscribers,
    totalDelivered,
    avgOpenRate: totalDelivered > 0 ? totalOpens / totalDelivered : 0,
  };

  return {
    mode,
    awsConfigured: admin !== null,
    awsError,
    sequences,
    summary,
  };
}

export default async function SequencesPage() {
  const initialData = await loadSequences();
  return <SequencesListClient initialData={initialData} />;
}
