import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { SequenceDefinition, StepFunnelMetric } from "@mailshot/shared";
import type {
  ExportedSequence,
  FailedExecutionSummary,
  SequenceInfo,
  SequenceSubscriber,
} from "@mailshot/sdk/admin";
import { listLocalSequences, type LocalSequenceEntry } from "@/lib/local-project";
import { getProjectDir, getStudioMode, tryGetAdmin } from "@/lib/studio-context";
import { SequenceDetailClient } from "@/components/sequences/sequence-detail-client";
import type { SequenceDeployStatus, SequenceDetailResponse } from "@/components/sequences/types";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  return {
    title: `${id} — Workflows`,
  };
}

async function loadSequenceDetail(id: string): Promise<SequenceDetailResponse | null> {
  const mode = getStudioMode();
  const projectDir = getProjectDir();
  const { admin, error: configError } = tryGetAdmin();

  let awsError = configError;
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
        awsError = err instanceof Error ? err.message : "Failed to list deployed workflows.";
        return [] as SequenceInfo[];
      }),
      admin.sequences.listSubscribers(id, 100).catch((err: unknown) => {
        warnings.push(
          err instanceof Error
            ? `Active subscribers unavailable: ${err.message}`
            : "Active subscribers unavailable.",
        );
        return { sequenceId: id, activeCount: 0, subscribers: [] as SequenceSubscriber[] };
      }),
      admin.engagement.getSequenceFunnel(id).catch((err: unknown) => {
        warnings.push(
          err instanceof Error
            ? `Funnel metrics unavailable: ${err.message}`
            : "Funnel metrics unavailable.",
        );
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
              warnings.push(
                err instanceof Error
                  ? `Failed executions unavailable: ${err.message}`
                  : "Failed executions unavailable.",
              );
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
              warnings.push(
                err instanceof Error
                  ? `Could not reconstruct workflow from AWS: ${err.message}`
                  : "Could not reconstruct workflow from AWS.",
              );
              return null as ExportedSequence | null;
            })
        : Promise.resolve<ExportedSequence | null>(null),
    ]);

    failedExecutions = failedRes;
    exported = exportedRes;
  }

  if (!local && !deployed && !exported) {
    return null;
  }

  const status: SequenceDeployStatus =
    local && deployed ? "deployed" : local ? "local-only" : "deployed-only";

  const definition: SequenceDefinition | null = local?.definition ?? exported?.definition ?? null;

  return {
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
}

export default async function SequenceDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const detail = await loadSequenceDetail(id);

  if (!detail) {
    notFound();
  }

  return <SequenceDetailClient initialData={detail} />;
}
