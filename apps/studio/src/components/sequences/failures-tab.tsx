"use client";

import * as React from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import type { FailedExecutionSummary } from "@mailshot/sdk/admin";
import { formatDateTime } from "@/lib/utils";
import {
  Badge,
  Button,
  EmptyState,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeaderCell,
  TableRow,
  Tooltip,
} from "@/components/ui";

export interface FailuresTabProps {
  failures: FailedExecutionSummary[];
  awsConfigured: boolean;
  stateMachineArn?: string;
}

export function FailuresTab({ failures, awsConfigured, stateMachineArn }: FailuresTabProps) {
  const [copiedArn, setCopiedArn] = React.useState<string | null>(null);

  const handleCopyArn = async (arn: string) => {
    try {
      await navigator.clipboard.writeText(arn);
      setCopiedArn(arn);
      toast.success("Copied execution ARN");
      window.setTimeout(() => {
        setCopiedArn((prev) => (prev === arn ? null : prev));
      }, 1800);
    } catch {
      toast.error("Unable to copy execution ARN.");
    }
  };

  if (!awsConfigured) {
    return (
      <EmptyState
        title="AWS stack not configured"
        description="Configure your AWS stack credentials in Settings to inspect failed Step Functions executions."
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

  if (failures.length === 0) {
    return (
      <EmptyState
        title="No failed executions"
        description="Recent Step Functions executions for this workflow have completed without failures."
      />
    );
  }

  return (
    <TableContainer>
      <Table>
        <TableHead>
          <TableRow>
            <TableHeaderCell>Execution</TableHeaderCell>
            <TableHeaderCell>Started</TableHeaderCell>
            <TableHeaderCell>Stopped</TableHeaderCell>
            <TableHeaderCell>Status</TableHeaderCell>
            <TableHeaderCell>Execution ARN</TableHeaderCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {failures.map((item, idx) => {
            const arn = item.executionArn ?? "";
            const isCopied = copiedArn === arn && arn.length > 0;
            return (
              <TableRow key={arn || `${item.name ?? "failure"}-${idx}`}>
                <TableCell className="font-mono text-sm text-content-primary">
                  {item.name ?? "—"}
                </TableCell>
                <TableCell className="tabular-nums text-content-secondary">
                  {formatDateTime(item.startDate)}
                </TableCell>
                <TableCell className="tabular-nums text-content-secondary">
                  {formatDateTime(item.stopDate)}
                </TableCell>
                <TableCell>
                  <Badge tone="danger">{item.status ?? "FAILED"}</Badge>
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <span
                      title={arn}
                      className="max-w-[280px] truncate font-mono text-xs text-content-secondary"
                    >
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
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
