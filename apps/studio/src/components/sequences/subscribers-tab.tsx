"use client";

import * as React from "react";
import Link from "next/link";
import { Square } from "lucide-react";
import { toast } from "sonner";
import type { SequenceSubscriber } from "@mailshot/sdk/admin";
import { formatFriendlyError, studioFetch } from "@/lib/errors";
import { formatDateTime, formatRelativeTime } from "@/lib/utils";
import {
  Badge,
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmptyState,
} from "@/components/ui";
import { DataTable, type DataTableColumnDef } from "@/components/ui/data-table";

export interface SubscribersTabProps {
  sequenceId: string;
  subscribers: SequenceSubscriber[];
  awsConfigured: boolean;
  isLoading?: boolean;
  onStopped: (email: string) => void;
}

export function SubscribersTab({
  sequenceId,
  subscribers,
  awsConfigured,
  isLoading = false,
  onStopped,
}: SubscribersTabProps) {
  const [target, setTarget] = React.useState<SequenceSubscriber | null>(null);
  const [stoppingArn, setStoppingArn] = React.useState<string | null>(null);

  const stopping = stoppingArn !== null;

  const handleConfirmStop = async () => {
    if (!target) return;
    setStoppingArn(target.executionArn);
    const toastId = toast.loading(`Stopping execution for ${target.email}…`);
    try {
      await studioFetch(
        `/api/sequences/${encodeURIComponent(sequenceId)}/stop-execution`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: target.email,
            executionArn: target.executionArn,
          }),
        },
        "stop the workflow execution",
      );
      toast.success(`Stopped execution for ${target.email}`, { id: toastId });
      onStopped(target.email);
      setTarget(null);
    } catch (err) {
      toast.error(formatFriendlyError(err, "stop the workflow execution"), { id: toastId });
    } finally {
      setStoppingArn(null);
    }
  };

  const columns = React.useMemo<DataTableColumnDef<SequenceSubscriber>[]>(
    () => [
      {
        id: "subscriber",
        header: "Subscriber",
        cell: ({ row }) => {
          const email = row.original.email;
          return (
            <Link
              href={`/subscribers/${encodeURIComponent(email)}`}
              className="font-medium text-content-primary underline-offset-2 transition-colors hover:text-accent hover:underline"
            >
              {email}
            </Link>
          );
        },
      },
      {
        id: "started",
        header: "Started",
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-content-secondary tabular-nums">
            <span>{formatDateTime(row.original.startedAt)}</span>
            <span className="ml-2 text-xs text-content-tertiary">
              ({formatRelativeTime(row.original.startedAt)})
            </span>
          </span>
        ),
      },
      {
        id: "type",
        header: "Type",
        cell: ({ row }) =>
          row.original.transactional ? (
            <Badge tone="accent">Transactional</Badge>
          ) : (
            <Badge tone="neutral">Marketing</Badge>
          ),
      },
      {
        id: "action",
        header: "Action",
        meta: { align: "right" as const },
        cell: ({ row }) => {
          const sub = row.original;
          const isStoppingRow = stoppingArn === sub.executionArn;
          return (
            <Button
              size="sm"
              variant="danger"
              iconSide="left"
              loading={isStoppingRow}
              disabled={stopping && !isStoppingRow}
              onClick={() => setTarget(sub)}
            >
              {!isStoppingRow && <Square className="size-3 shrink-0" aria-hidden="true" />}
              Stop execution
            </Button>
          );
        },
      },
    ],
    [stopping, stoppingArn],
  );

  if (!awsConfigured) {
    return (
      <EmptyState
        title="AWS stack not configured"
        description="Configure your AWS stack environment variables in Settings to inspect active executions and stop subscribers."
        action={
          <Button variant="secondary" asChild>
            <Link href="/settings">Open settings</Link>
          </Button>
        }
      />
    );
  }

  return (
    <>
      <DataTable
        columns={columns}
        data={subscribers}
        getRowId={(row) => `${row.email}-${row.executionArn}`}
        isLoading={isLoading}
        skeletonRows={5}
        ariaLabel="Active workflow subscribers"
        emptyState={
          <EmptyState
            title="No active subscribers"
            description="Nobody is currently running inside this workflow."
          />
        }
      />

      <Dialog
        open={target !== null}
        onOpenChange={(open) => {
          if (!open && !stopping) setTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Stop workflow execution?</DialogTitle>
            <DialogDescription>
              This immediately aborts the Step Functions execution for{" "}
              <span className="font-medium text-content-primary">{target?.email}</span> and removes
              them from <span className="font-medium text-content-primary">{sequenceId}</span>.
              Remaining scheduled steps will not send.
            </DialogDescription>
          </DialogHeader>

          {target && (
            <div className="rounded-xl bg-surface-sunken/70 px-3.5 py-2.5">
              <p className="text-xs font-medium text-content-tertiary">Execution ARN</p>
              <p className="mt-0.5 break-all text-xs text-content-secondary">
                {target.executionArn}
              </p>
            </div>
          )}

          <DialogFooter>
            <DialogClose asChild>
              <Button variant="secondary" disabled={stopping}>
                Cancel
              </Button>
            </DialogClose>
            <Button
              variant="danger-solid"
              loading={stopping}
              onClick={() => void handleConfirmStop()}
            >
              Stop execution
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
