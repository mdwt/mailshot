"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, Plus, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { NewWorkflowDialog } from "./new-workflow-dialog";
import type { SequenceDeployStatus, SequenceListItem, SequencesListResponse } from "./types";
import { formatNumber, formatPercent } from "@/lib/utils";
import { Badge, Button, EmptyState, PageHeader, StatStrip, Tooltip } from "@/components/ui";

function statusBadge(status: SequenceDeployStatus) {
  switch (status) {
    case "deployed":
      return <Badge tone="success">Deployed</Badge>;
    case "local-only":
      return <Badge tone="accent">Local only</Badge>;
    case "deployed-only":
      return <Badge tone="neutral">Cloud only</Badge>;
  }
}

export interface SequencesListClientProps {
  initialData: SequencesListResponse;
}

export function SequencesListClient({ initialData }: SequencesListClientProps) {
  const [data, setData] = React.useState<SequencesListResponse>(initialData);
  const [refreshing, setRefreshing] = React.useState(false);
  const [dialogOpen, setDialogOpen] = React.useState(false);

  const isCloud = data.mode === "cloud";

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      const res = await fetch("/api/sequences", { cache: "no-store" });
      const json = (await res.json()) as SequencesListResponse & { error?: string };
      if (!res.ok) {
        throw new Error(json.error || "Failed to refresh workflows.");
      }
      setData(json);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to refresh workflows.");
    } finally {
      setRefreshing(false);
    }
  };

  const totals = React.useMemo(() => {
    let activeSubscribers = 0;
    let totalDelivered = 0;
    let totalOpens = 0;

    for (const seq of data.sequences) {
      activeSubscribers += seq.activeExecutionCount;
      totalDelivered += seq.counters.deliveryCount;
      totalOpens += seq.counters.openCount;
    }

    const avgOpenRate = totalDelivered > 0 ? totalOpens / totalDelivered : 0;

    return {
      totalWorkflows: data.sequences.length,
      activeSubscribers,
      totalDelivered,
      avgOpenRate,
    };
  }, [data.sequences]);

  const existingIds = React.useMemo(() => data.sequences.map((s) => s.id), [data.sequences]);

  const newWorkflowButton = isCloud ? (
    <Tooltip content="Switch to local mode to create new workflows.">
      <span>
        <Button variant="primary" iconSide="left" disabled>
          <Plus className="size-4 shrink-0" aria-hidden="true" />
          New workflow
        </Button>
      </span>
    </Tooltip>
  ) : (
    <Button variant="primary" iconSide="left" onClick={() => setDialogOpen(true)}>
      <Plus className="size-4 shrink-0" aria-hidden="true" />
      New workflow
    </Button>
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Workflows"
        description="Automated multi-step email sequences orchestrated by AWS Step Functions and triggered via EventBridge."
        action={
          <>
            <Button
              variant="secondary"
              iconSide="left"
              loading={refreshing}
              onClick={() => void handleRefresh()}
            >
              {!refreshing && <RefreshCw className="size-3.5 shrink-0" aria-hidden="true" />}
              Refresh
            </Button>
            {newWorkflowButton}
          </>
        }
      />

      <StatStrip
        items={[
          {
            label: "Total workflows",
            value: formatNumber(totals.totalWorkflows),
          },
          {
            label: "Active subscribers",
            value: formatNumber(totals.activeSubscribers),
          },
          {
            label: "Total delivered",
            value: formatNumber(totals.totalDelivered, true),
          },
          {
            label: "Avg open rate",
            value: formatPercent(totals.avgOpenRate, { isRatio: true }),
          },
        ]}
      />

      {!data.awsConfigured && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border-subtle bg-surface-sunken px-4 py-3 text-sm text-content-secondary"
        >
          <p className="text-pretty">
            AWS stack is not configured yet — showing local workflows only. Connect AWS credentials
            in Settings to view live subscriber counts and delivery metrics.
          </p>
          <Link href="/settings" className="text-sm font-medium text-accent hover:underline">
            Open settings
          </Link>
        </div>
      )}

      {data.awsConfigured && data.awsError && (
        <div
          role="alert"
          className="rounded-xl border border-warning/30 bg-warning-soft px-4 py-3 text-sm text-warning"
        >
          {data.awsError}
        </div>
      )}

      {data.sequences.length === 0 ? (
        <EmptyState
          title="No workflows yet"
          description={
            isCloud
              ? "No deployed Step Functions sequences were found in this AWS stack."
              : "Create your first automated email sequence to scaffold a canonical sequence.config.ts file and design its flow visually."
          }
          action={
            !isCloud ? (
              <Button variant="secondary" onClick={() => setDialogOpen(true)}>
                Create first workflow
              </Button>
            ) : undefined
          }
        />
      ) : (
        <ul role="list" className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {data.sequences.map((seq) => (
            <WorkflowCard key={seq.id} sequence={seq} />
          ))}
        </ul>
      )}

      <NewWorkflowDialog open={dialogOpen} onOpenChange={setDialogOpen} existingIds={existingIds} />
    </div>
  );
}

function WorkflowCard({ sequence }: { sequence: SequenceListItem }) {
  const delivered = sequence.counters.deliveryCount;
  const openRate = delivered > 0 ? sequence.counters.openCount / delivered : 0;
  const clickRate = delivered > 0 ? sequence.counters.clickCount / delivered : 0;

  return (
    <li>
      <Link
        href={`/sequences/${encodeURIComponent(sequence.id)}`}
        className="group flex h-full flex-col justify-between gap-4 rounded-xl border border-border-subtle bg-surface-raised p-5 shadow-raised transition-[border-color] duration-150 ease-out hover:border-border-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <div className="flex flex-col gap-2.5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <h2 className="truncate font-mono text-base font-semibold tracking-tight text-content-primary">
                {sequence.id}
              </h2>
              {statusBadge(sequence.status)}
              {sequence.transactional && <Badge tone="warning">Transactional</Badge>}
            </div>
            <ArrowRight
              className="mt-1 size-4 shrink-0 text-content-tertiary transition-[transform,color] duration-150 ease-out group-hover:translate-x-0.5 group-hover:text-content-primary"
              aria-hidden="true"
            />
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-content-secondary">
            {sequence.triggerDetailType ? (
              <span className="inline-flex min-w-0 items-center gap-1.5">
                <span className="text-content-tertiary">Trigger</span>
                <code className="truncate rounded bg-surface-sunken px-1.5 py-0.5 font-mono text-xs text-content-primary ring-1 ring-inset ring-border-subtle">
                  {sequence.triggerDetailType}
                </code>
              </span>
            ) : (
              <span className="text-content-tertiary">Open workflow to inspect AWS definition</span>
            )}
            {sequence.stepCount !== null && (
              <span className="tabular-nums text-content-tertiary">
                {sequence.stepCount} {sequence.stepCount === 1 ? "step" : "steps"}
              </span>
            )}
          </div>

          {sequence.localError && (
            <p className="rounded-lg bg-danger-soft px-2.5 py-1.5 text-xs text-danger">
              Config parse error: {sequence.localError}
            </p>
          )}
        </div>

        <dl className="grid grid-cols-4 gap-3 pt-3 hairline-t">
          <div>
            <dt className="truncate text-[11px] font-medium text-content-tertiary">Active</dt>
            <dd className="mt-0.5 text-sm font-semibold text-content-primary tabular-nums">
              {formatNumber(sequence.activeExecutionCount)}
            </dd>
          </div>
          <div>
            <dt className="truncate text-[11px] font-medium text-content-tertiary">Delivered</dt>
            <dd className="mt-0.5 text-sm font-semibold text-content-primary tabular-nums">
              {formatNumber(delivered, true)}
            </dd>
          </div>
          <div>
            <dt className="truncate text-[11px] font-medium text-content-tertiary">Open rate</dt>
            <dd className="mt-0.5 text-sm font-semibold text-content-primary tabular-nums">
              {formatPercent(openRate, { isRatio: true })}
            </dd>
          </div>
          <div>
            <dt className="truncate text-[11px] font-medium text-content-tertiary">Click rate</dt>
            <dd className="mt-0.5 text-sm font-semibold text-content-primary tabular-nums">
              {formatPercent(clickRate, { isRatio: true })}
            </dd>
          </div>
        </dl>
      </Link>
    </li>
  );
}
