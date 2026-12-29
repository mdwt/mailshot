"use client";

import * as React from "react";
import { Square } from "lucide-react";
import { toast } from "sonner";
import type { SequenceSubscriber } from "@mailshot/sdk/admin";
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
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeaderCell,
  TableRow,
} from "@/components/ui";

export interface SubscribersTabProps {
  sequenceId: string;
  subscribers: SequenceSubscriber[];
  awsConfigured: boolean;
  onStopped: (email: string) => void;
}

export function SubscribersTab({
  sequenceId,
  subscribers,
  awsConfigured,
  onStopped,
}: SubscribersTabProps) {
  const [target, setTarget] = React.useState<SequenceSubscriber | null>(null);
  const [stopping, setStopping] = React.useState(false);

  const handleConfirmStop = async () => {
    if (!target) return;
    setStopping(true);
    try {
      const res = await fetch(`/api/sequences/${encodeURIComponent(sequenceId)}/stop-execution`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: target.email,
          executionArn: target.executionArn,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Failed to stop execution.");
      }
      toast.success(`Stopped execution for ${target.email}`);
      onStopped(target.email);
      setTarget(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to stop execution.");
    } finally {
      setStopping(false);
    }
  };

  if (!awsConfigured) {
    return (
      <EmptyState
        title="AWS stack not configured"
        description="Configure your AWS stack environment variables in Settings to inspect live Step Functions executions and stop active subscribers."
      />
    );
  }

  if (subscribers.length === 0) {
    return (
      <EmptyState
        title="No active subscribers"
        description="Nobody is currently running inside this workflow. Subscribers appear here once an EventBridge trigger starts an execution."
      />
    );
  }

  return (
    <>
      <TableContainer>
        <Table>
          <TableHead>
            <TableRow>
              <TableHeaderCell>Subscriber</TableHeaderCell>
              <TableHeaderCell>Started</TableHeaderCell>
              <TableHeaderCell>Type</TableHeaderCell>
              <TableHeaderCell className="text-right">Action</TableHeaderCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {subscribers.map((sub) => (
              <TableRow key={`${sub.email}-${sub.executionArn}`}>
                <TableCell className="font-mono text-sm text-content-primary">
                  {sub.email}
                </TableCell>
                <TableCell className="tabular-nums text-content-secondary">
                  <span>{formatDateTime(sub.startedAt)}</span>
                  <span className="ml-2 text-xs text-content-tertiary">
                    ({formatRelativeTime(sub.startedAt)})
                  </span>
                </TableCell>
                <TableCell>
                  {sub.transactional ? (
                    <Badge tone="accent">Transactional</Badge>
                  ) : (
                    <Badge tone="neutral">Marketing</Badge>
                  )}
                </TableCell>
                <TableCell className="text-right">
                  <Button size="sm" variant="danger" iconSide="left" onClick={() => setTarget(sub)}>
                    <Square className="size-3 shrink-0" aria-hidden="true" />
                    Stop execution
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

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
              <span className="font-mono text-content-primary">{target?.email}</span> and removes
              them from <span className="font-mono text-content-primary">{sequenceId}</span>.
              Remaining scheduled steps will not send.
            </DialogDescription>
          </DialogHeader>

          {target && (
            <div className="rounded-lg border border-border-subtle bg-surface-sunken px-3 py-2">
              <p className="text-xs font-medium text-content-tertiary">Execution ARN</p>
              <p className="mt-0.5 break-all font-mono text-xs text-content-secondary">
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
