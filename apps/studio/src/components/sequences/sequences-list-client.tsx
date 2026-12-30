"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Plus, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { NewWorkflowDialog } from "./new-workflow-dialog";
import type {
  SequenceDeployStatus,
  SequenceListItem,
  SequencesListResponse,
  SequencesStatusFilter,
} from "./types";
import { formatFriendlyError, studioFetch } from "@/lib/errors";
import { cn, formatNumber, formatPercent } from "@/lib/utils";
import { Badge, Button, EmptyState, PageHeader, Tooltip } from "@/components/ui";
import { DataTable, type DataTableColumnDef } from "@/components/ui/data-table";

const STATUS_FILTER_OPTIONS: Array<{ value: SequencesStatusFilter; label: string }> = [
  { value: "all", label: "All" },
  { value: "deployed", label: "Deployed" },
  { value: "draft", label: "Local draft" },
];

function statusBadge(status: SequenceDeployStatus) {
  switch (status) {
    case "deployed":
      return <Badge tone="success">Deployed</Badge>;
    case "local-only":
      return <Badge tone="accent">Local draft</Badge>;
    case "deployed-only":
      return <Badge tone="neutral">Cloud only</Badge>;
    default: {
      const _exhaustive: never = status;
      return _exhaustive;
    }
  }
}

export interface SequencesListClientProps {
  initialData: SequencesListResponse;
}

export function SequencesListClient({ initialData }: SequencesListClientProps) {
  const router = useRouter();
  const [data, setData] = React.useState<SequencesListResponse>(initialData);
  const [searchInput, setSearchInput] = React.useState("");
  const [debouncedQuery, setDebouncedQuery] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<SequencesStatusFilter>("all");
  const [isFetching, setIsFetching] = React.useState(false);
  const [fetchError, setFetchError] = React.useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = React.useState(false);

  const isFirstRenderRef = React.useRef(true);
  const requestSeqRef = React.useRef(0);

  const isCloud = data.mode === "cloud";

  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 240);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const fetchSequences = React.useCallback(
    async (options?: { q?: string; status?: SequencesStatusFilter; notifyRefresh?: boolean }) => {
      const seq = ++requestSeqRef.current;
      const q = options?.q ?? debouncedQuery;
      const status = options?.status ?? statusFilter;

      const params = new URLSearchParams();
      if (q) params.set("q", q);
      if (status !== "all") params.set("status", status);
      const queryString = params.toString();

      setIsFetching(true);
      setFetchError(null);
      const toastId = options?.notifyRefresh ? toast.loading("Refreshing workflows…") : undefined;

      try {
        const json = await studioFetch<SequencesListResponse>(
          queryString ? `/api/sequences?${queryString}` : "/api/sequences",
          { cache: "no-store" },
          "load workflows",
        );
        if (seq !== requestSeqRef.current) return;
        setData(json);
        if (toastId !== undefined) {
          toast.success("Workflows refreshed", { id: toastId });
        }
      } catch (err) {
        if (seq !== requestSeqRef.current) return;
        const msg = formatFriendlyError(err, "load workflows");
        setFetchError(msg);
        if (toastId !== undefined) {
          toast.error(msg, { id: toastId });
        } else {
          toast.error(msg);
        }
      } finally {
        if (seq === requestSeqRef.current) {
          setIsFetching(false);
        }
      }
    },
    [debouncedQuery, statusFilter],
  );

  React.useEffect(() => {
    if (isFirstRenderRef.current) {
      isFirstRenderRef.current = false;
      return;
    }
    void fetchSequences();
  }, [fetchSequences]);

  const totals = React.useMemo(() => {
    if (data.summary) {
      return {
        totalWorkflows: data.summary.totalWorkflows,
        activeSubscribers: data.summary.activeSubscribers,
        totalDelivered: data.summary.totalDelivered,
        avgOpenRate: data.summary.avgOpenRate,
      };
    }

    let activeSubscribers = 0;
    let totalDelivered = 0;
    let totalOpens = 0;

    for (const seq of data.sequences) {
      activeSubscribers += seq.activeExecutionCount;
      totalDelivered += seq.counters.deliveryCount;
      totalOpens += seq.counters.openCount;
    }

    return {
      totalWorkflows: data.sequences.length,
      activeSubscribers,
      totalDelivered,
      avgOpenRate: totalDelivered > 0 ? totalOpens / totalDelivered : 0,
    };
  }, [data]);

  const existingIds = React.useMemo(() => data.sequences.map((s) => s.id), [data.sequences]);
  const hasActiveFilter = statusFilter !== "all" || Boolean(debouncedQuery);

  const columns = React.useMemo<DataTableColumnDef<SequenceListItem>[]>(
    () => [
      {
        id: "workflow",
        header: "Workflow",
        cell: ({ row }) => {
          const seq = row.original;
          return (
            <div className="flex max-w-sm flex-col gap-0.5 whitespace-normal">
              <div className="flex flex-wrap items-center gap-2">
                <span className="truncate font-medium text-content-primary">{seq.id}</span>
                {seq.transactional && <Badge tone="warning">Transactional</Badge>}
              </div>
              <span className="truncate text-xs text-content-tertiary">
                {seq.triggerDetailType ? seq.triggerDetailType : "Inspect AWS definition"}
              </span>
              {seq.localError && (
                <span className="truncate text-xs text-danger">Config parse error</span>
              )}
            </div>
          );
        },
      },
      {
        id: "status",
        header: "Status",
        cell: ({ row }) => statusBadge(row.original.status),
      },
      {
        id: "steps",
        header: "Steps",
        meta: { align: "right" as const },
        cell: ({ row }) =>
          row.original.stepCount !== null ? formatNumber(row.original.stepCount) : "—",
      },
      {
        id: "active",
        header: "Active",
        meta: { align: "right" as const },
        cell: ({ row }) => formatNumber(row.original.activeExecutionCount),
      },
      {
        id: "delivered",
        header: "Delivered",
        meta: { align: "right" as const },
        cell: ({ row }) => formatNumber(row.original.counters.deliveryCount, true),
      },
      {
        id: "openRate",
        header: "Open rate",
        meta: { align: "right" as const },
        cell: ({ row }) => {
          const delivered = row.original.counters.deliveryCount;
          return delivered > 0
            ? formatPercent(row.original.counters.openCount / delivered, { isRatio: true })
            : "—";
        },
      },
      {
        id: "action",
        header: "",
        meta: { align: "right" as const },
        cell: ({ row }) => (
          <Link
            href={`/sequences/${encodeURIComponent(row.original.id)}`}
            className="inline-flex items-center gap-1 text-xs font-medium text-accent transition-colors hover:text-content-primary"
          >
            <span>Open editor</span>
            <ArrowRight className="size-3.5 shrink-0" aria-hidden="true" />
          </Link>
        ),
      },
    ],
    [],
  );

  const statusFilterPills = (
    <div
      role="group"
      aria-label="Filter workflows by status"
      className="inline-flex items-center gap-0.5 rounded-lg bg-surface-sunken/70 p-0.5"
    >
      {STATUS_FILTER_OPTIONS.map((option) => {
        const active = statusFilter === option.value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => setStatusFilter(option.value)}
            className={cn(
              "h-7 cursor-pointer rounded-md px-2.5 text-xs font-medium transition-colors",
              "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
              active
                ? "bg-surface-raised text-content-primary shadow-raised"
                : "text-content-secondary hover:text-content-primary",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );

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
        info="Automated multi-step email sequences orchestrated by AWS Step Functions and triggered via EventBridge."
        action={
          <>
            <Button
              variant="secondary"
              iconSide="left"
              loading={isFetching}
              onClick={() => void fetchSequences({ notifyRefresh: true })}
            >
              {!isFetching && <RefreshCw className="size-3.5 shrink-0" aria-hidden="true" />}
              Refresh
            </Button>
            {newWorkflowButton}
          </>
        }
      />

      <div className="rounded-xl bg-surface-sunken/70 p-5">
        <dl className="grid grid-cols-2 gap-6 lg:grid-cols-4">
          <div className="flex min-w-0 flex-col gap-1">
            <dt className="truncate text-xs font-medium text-content-secondary">Total workflows</dt>
            <dd className="text-2xl font-semibold tracking-tight text-content-primary tabular-nums">
              {formatNumber(totals.totalWorkflows)}
            </dd>
          </div>
          <div className="flex min-w-0 flex-col gap-1">
            <dt className="truncate text-xs font-medium text-content-secondary">
              Active subscribers
            </dt>
            <dd className="text-2xl font-semibold tracking-tight text-content-primary tabular-nums">
              {formatNumber(totals.activeSubscribers)}
            </dd>
          </div>
          <div className="flex min-w-0 flex-col gap-1">
            <dt className="truncate text-xs font-medium text-content-secondary">Total delivered</dt>
            <dd className="text-2xl font-semibold tracking-tight text-content-primary tabular-nums">
              {formatNumber(totals.totalDelivered, true)}
            </dd>
          </div>
          <div className="flex min-w-0 flex-col gap-1">
            <dt className="truncate text-xs font-medium text-content-secondary">Avg open rate</dt>
            <dd className="text-2xl font-semibold tracking-tight text-content-primary tabular-nums">
              {formatPercent(totals.avgOpenRate, { isRatio: true })}
            </dd>
          </div>
        </dl>
      </div>

      {!data.awsConfigured && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface-sunken/70 px-4 py-3 text-sm text-content-secondary"
        >
          <p className="text-pretty">
            Showing local workflows only. Connect AWS credentials in Settings for live subscriber
            counts and delivery metrics.
          </p>
          <Link href="/settings" className="text-sm font-medium text-accent hover:underline">
            Open settings
          </Link>
        </div>
      )}

      {data.awsConfigured && data.awsError && (
        <div role="alert" className="rounded-xl bg-warning-soft/80 px-4 py-3 text-sm text-warning">
          {data.awsError}
        </div>
      )}

      {fetchError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-danger-soft/80 px-4 py-3 text-sm text-danger"
        >
          <span>{fetchError}</span>
          <Button size="sm" variant="secondary" onClick={() => void fetchSequences()}>
            Try again
          </Button>
        </div>
      )}

      <DataTable
        columns={columns}
        data={data.sequences}
        getRowId={(row) => row.id}
        isLoading={isFetching && data.sequences.length === 0}
        isFetching={isFetching}
        skeletonRows={5}
        searchValue={searchInput}
        onSearchChange={setSearchInput}
        searchPlaceholder="Search workflows, triggers, senders…"
        filters={statusFilterPills}
        onRowClick={(row) => router.push(`/sequences/${encodeURIComponent(row.id)}`)}
        ariaLabel="Email workflows"
        emptyState={
          hasActiveFilter ? (
            <EmptyState
              title="No matching workflows"
              description="No workflows matched your search or status filter."
              action={
                <Button
                  variant="secondary"
                  onClick={() => {
                    setSearchInput("");
                    setDebouncedQuery("");
                    setStatusFilter("all");
                  }}
                >
                  Clear filters
                </Button>
              }
            />
          ) : (
            <EmptyState
              title="No workflows yet"
              description={
                isCloud
                  ? "No deployed Step Functions sequences were found in this AWS stack."
                  : "Create your first automated email sequence to scaffold sequence.config.ts and design its flow."
              }
              action={
                !isCloud ? (
                  <Button variant="secondary" onClick={() => setDialogOpen(true)}>
                    Create first workflow
                  </Button>
                ) : undefined
              }
            />
          )
        }
      />

      <NewWorkflowDialog open={dialogOpen} onOpenChange={setDialogOpen} existingIds={existingIds} />
    </div>
  );
}
