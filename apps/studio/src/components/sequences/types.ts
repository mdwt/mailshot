import type { SequenceDefinition, SequenceStatsCounters, StepFunnelMetric } from "@mailshot/shared";
import type {
  ExportedSequence,
  FailedExecutionSummary,
  SequenceInfo,
  SequenceSubscriber,
} from "@mailshot/sdk/admin";
import type { LocalSequenceEntry } from "@/lib/local-project";
import type { StudioMode } from "@/lib/studio-context";

export type SequenceDeployStatus = "deployed" | "local-only" | "deployed-only";

export type SequencesStatusFilter = "all" | "deployed" | "draft";

export interface SequenceListItem {
  id: string;
  dir?: string;
  status: SequenceDeployStatus;
  transactional: boolean;
  captureReplies: boolean;
  triggerDetailType?: string;
  sender?: {
    fromName: string;
    fromEmail: string;
  };
  stepCount: number | null;
  templateCount: number;
  activeExecutionCount: number;
  counters: SequenceStatsCounters;
  stateMachineArn?: string;
  canonical?: boolean;
  localError?: string;
}

export interface SequencesListSummary {
  totalWorkflows: number;
  deployedCount: number;
  draftCount: number;
  activeSubscribers: number;
  totalDelivered: number;
  avgOpenRate: number;
}

export interface SequencesListResponse {
  mode: StudioMode;
  awsConfigured: boolean;
  awsError?: string;
  sequences: SequenceListItem[];
  summary?: SequencesListSummary;
}

export interface SequenceDetailResponse {
  id: string;
  mode: StudioMode;
  status: SequenceDeployStatus;
  awsConfigured: boolean;
  awsError?: string;
  local: LocalSequenceEntry | null;
  deployed: SequenceInfo | null;
  exported: ExportedSequence | null;
  definition: SequenceDefinition | null;
  rawSource: string | null;
  canonical: boolean;
  subscribers: SequenceSubscriber[];
  activeCount: number;
  funnel: StepFunnelMetric[];
  failedExecutions: FailedExecutionSummary[];
  warnings: string[];
}

/**
 * Identifies what is currently selected in the workflow inspector.
 * - "trigger": trigger, sender, events, exitOn, timeoutMinutes
 * - "steps.<idx>..." : a specific step in the nested step tree
 * - "event.<idx>": an EventEmail item (opens trigger & events inspector focused on events)
 * - "exit.<idx>": an ExitEvent item (opens trigger & events inspector focused on exitOn)
 */
export type InspectorSelection =
  | { kind: "trigger"; section?: "trigger" | "sender" | "events" | "exit" }
  | { kind: "step"; path: string };
