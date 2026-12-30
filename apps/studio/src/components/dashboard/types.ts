import type {
  BroadcastWithStats,
  CallerIdentityInfo,
  DeliveryStatsSummary,
  SequenceInfo,
  SesStatusInfo,
  StackStatusInfo,
} from "@mailshot/sdk/admin";
import type { EmailEvent, TimeSeriesPoint } from "@mailshot/shared";
import type { StudioMode } from "@/lib/studio-context";

export type SesAccountSummary = Omit<SesStatusInfo, "identities">;

export interface LocalSequenceSummary {
  id: string;
  dir: string;
  stepCount: number;
  templateCount: number;
  triggerDetailType: string | null;
  fromEmail: string | null;
  transactional: boolean;
  canonical: boolean;
  error?: string;
}

export interface PartialErrorInfo {
  source: string;
  message: string;
}

export interface DashboardResponse {
  configured: boolean;
  mode: StudioMode;
  projectDir: string | null;
  stackName: string | null;
  region: string;
  missing: string[];
  error: string | null;
  identity: CallerIdentityInfo | null;
  stack: StackStatusInfo | null;
  ses: SesAccountSummary | null;
  sequences: SequenceInfo[];
  broadcasts: BroadcastWithStats[];
  stats: DeliveryStatsSummary | null;
  timeSeries: TimeSeriesPoint[];
  localSequences: LocalSequenceSummary[];
  recentEvents: EmailEvent[];
  partialErrors: PartialErrorInfo[];
}
