"use client";

import * as React from "react";
import Link from "next/link";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import type { FailedExecutionSummary } from "@mailshot/sdk/admin";
import { formatDateTime } from "@/lib/utils";
import { Badge, Button, EmptyState, Tooltip } from "@/components/ui";
import { DataTable, type DataTableColumnDef } from "@/components/ui/data-table";

export interface FailuresTabProps {
  failures: FailedExecutionSummary[];
  awsConfigured: boolean;
  stateMachineArn?: string;
  isLoading?: boolean;
}

const EMAIL_PATTERN = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;

function extractSubscriberEmail(item: FailedExecutionSummary): string | null {
  const maybeEmail = (item as FailedExecutionSummary & { email?: unknown }).email;
  if (typeof maybeEmail === "string" && EMAIL_PATTERN.test(maybeEmail)) {
    return maybeEmail.trim();
  }
  if (item.name) {
    const match = item.name.match(EMAIL_PATTERN);
    if (match) return match[0];
  }
  return null;
}

function formatStatusLabel(status?: string): string {
  if (!status) return "Failed";
  const lower = status.toLowerCase().replace(/_/g, " ");
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

export function FailuresTab({
  failures,
  awsConfigured,
  stateMachineArn,
  isLoading = false,
}: FailuresTabProps) {
  const [copiedArn, setCopiedArn] = React.useState<string | null>(null);

  const handleCopyArn = React.useCallback(async (arn: string) => {
    try {
      await navigator.clipboard.writeText(arn);
      setCopiedArn(arn);
      toast.success("Copied execution ARN");
      window.setTimeout(() => {
        setCopiedArn((prev) => (prev === arn ? null : prev));
      }, 1800);
    } catch {
      toast.error("Couldn't copy execution ARN to your clipboard.");
    }
  }, []);

  const columns = React.useMemo<DataTableColumnDef<FailedExecutionSummary>[]>(
    () => [
      {
        id: "execution",
        header: "Execution / Subscriber",
        cell: ({ row }) => {
          const item = row.original;
          const email = extractSubscriberEmail(item);
          if (email) {
            return (
              <div className="flex flex-col gap-0.5 whitespace-normal">
                <Link
                  href={`/subscribers/${encodeURIComponent(email)}`}
                  className="font-medium text-content-primary underline-offset-2 transition-colors hover:text-accent hover:underline"
                >
                  {email}
                </Link>
                {item.name && item.name !== email && (
                  <span className="truncate text-xs text-content-tertiary">{item.name}</span>
                )}
              </div>
            );
          }
          return <span className="text-sm text-content-primary">{item.name ?? "—"}</span>;
        },
      },
      {
        id: "started",
        header: "Started",
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-content-secondary tabular-nums">
            {formatDateTime(row.original.startDate)}
          </span>
        ),
      },
      {
        id: "stopped",
        header: "Stopped",
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-content-secondary tabular-nums">
            {formatDateTime(row.original.stopDate)}
          </span>
        ),
      },
      {
        id: "status",
        header: "Status",
        cell: ({ row }) => <Badge tone="danger">{formatStatusLabel(row.original.status)}</Badge>,
      },
      {
        id: "arn",
        header: "Execution ARN",
        cell: ({ row }) => {
          const arn = row.original.executionArn ?? "";
          const isCopied = copiedArn === arn && arn.length > 0;
          return (
            <div className="flex items-center gap-2">
              <span title={arn} className="max-w-[280px] truncate text-xs text-content-secondary">
                {arn || "—"}
              </span>
              {arn && (
                <Tooltip content={isCopied ? "Copied" : "Copy execution ARN"}>
                  <Button
                    size="sm"
                    variant="ghost"
                    iconOnly
                    aria-label="Copy execution ARN"
                    onClick={() => void handleCopyArn(arn)}
                  >
                    {isCopied ? (
                      <Check className="size-3.5 shrink-0 text-success" aria-hidden="true" />
                    ) : (
                      <Copy className="size-3.5 shrink-0" aria-hidden="true" />
                    )}
                  </Button>
                </Tooltip>
              )}
            </div>
          );
        },
      },
    ],
    [copiedArn, handleCopyArn],
  );

  if (!awsConfigured) {
    return (
      <EmptyState
        title="AWS stack not configured"
        description="Configure your AWS stack credentials in Settings to inspect failed executions."
        action={
          <Button variant="secondary" asChild>
            <Link href="/settings">Open settings</Link>
          </Button>
        }
      />
    );
  }

  if (!stateMachineArn) {
    return (
      <EmptyState
        title="Workflow not deployed yet"
        description="Deploy this sequence to AWS Step Functions to track execution health and failures."
      />
    );
  }

  return (
    <DataTable
      columns={columns}
      data={failures}
      getRowId={(row, idx) => row.executionArn || `${row.name ?? "failure"}-${idx}`}
      isLoading={isLoading}
      skeletonRows={5}
      ariaLabel="Failed workflow executions"
      emptyState={
        <EmptyState
          title="No failed executions"
          description="Recent Step Functions executions for this workflow completed without failures."
        />
      }
    />
  );
}
