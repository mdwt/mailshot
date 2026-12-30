import type { AI_PROVIDER_IDS, EMAIL_EVENT_TYPES } from "./constants.js";

export interface Subscriber {
  email: string;
  firstName: string;
  attributes?: Record<string, unknown>;
  tags?: string[];
}

export interface SubscriberProfile {
  PK: string;
  SK: "PROFILE";
  email: string;
  firstName: string;
  unsubscribed: boolean;
  suppressed: boolean;
  tags?: string[];
  createdAt: string;
  updatedAt: string;
  [key: string]: unknown;
}

export interface ActiveExecution {
  PK: string;
  SK: string;
  executionArn: string;
  sequenceId: string;
  startedAt: string;
  // Absent on rows created before transactional support; treated as marketing (false).
  transactional?: boolean;
}

// Inverted-index row written alongside ActiveExecution to query subscribers per sequence without a GSI.
export interface SequenceExecutionItem {
  PK: string;
  SK: string;
  email: string;
  executionArn: string;
  startedAt: string;
  transactional?: boolean;
}

export interface SendLog {
  PK: string;
  SK: string;
  templateKey: string;
  sequenceId: string;
  subject: string;
  sesMessageId: string;
  ttl?: number;
}

export interface SuppressionRecord {
  PK: string;
  SK: "SUPPRESSION";
  reason: "bounce" | "complaint";
  bounceType?: string;
  sesNotificationId: string;
  recordedAt: string;
}

export interface RegisterInput {
  action: "register";
  sequenceId: string;
  subscriber: Subscriber;
  executionArn: string;
  transactional?: boolean;
}

export interface SingleSendInput {
  action: "send";
  templateKey: string;
  subject: string;
  variants?: undefined;
  sequenceId?: string;
  subscriber: Subscriber;
  sender?: SenderConfig;
  transactional?: boolean;
}

export interface VariantSendInput {
  action: "send";
  variants: SendVariant[];
  templateKey?: undefined;
  subject?: undefined;
  sequenceId?: string;
  subscriber: Subscriber;
  sender?: SenderConfig;
  transactional?: boolean;
}

export type SendInput = SingleSendInput | VariantSendInput;

export interface FireAndForgetInput {
  action: "fire_and_forget";
  templateKey: string;
  subject: string;
  subscriber: Subscriber;
  sender?: SenderConfig;
  sequenceId?: string;
  transactional?: boolean;
}

export interface CompleteInput {
  action: "complete";
  sequenceId: string;
  subscriber: Pick<Subscriber, "email">;
  executionArn: string;
}

export type SendEmailInput = RegisterInput | SendInput | FireAndForgetInput | CompleteInput;

export interface RegisterOutput {
  registered: true;
}

export interface SendSuccessOutput {
  sent: true;
  messageId: string;
}

export interface SendSkippedOutput {
  sent: false;
  reason: "unsubscribed" | "suppressed";
}

export type SendOutput = SendSuccessOutput | SendSkippedOutput;

export type CheckConditionInput =
  | {
      check: "subscriber_field_exists";
      field: string;
      value?: undefined;
      templateKey?: undefined;
      subscriber: Pick<Subscriber, "email">;
    }
  | {
      check: "subscriber_field_equals";
      field: string;
      value: string;
      templateKey?: undefined;
      subscriber: Pick<Subscriber, "email">;
    }
  | {
      check: "has_been_sent";
      templateKey: string;
      field?: undefined;
      value?: undefined;
      subscriber: Pick<Subscriber, "email">;
    };

export interface CheckConditionOutput {
  result: boolean;
}

export interface UnsubscribeTokenPayload {
  email: string;
  sendTimestamp: string;
  sequenceId?: string;
  templateKey?: string;
}

export type EmailEventType = (typeof EMAIL_EVENT_TYPES)[number];

export interface EmailEvent {
  PK: string;
  SK: string;
  eventType: EmailEventType;
  templateKey: string;
  sequenceId: string;
  subject: string;
  body?: string;
  linkUrl?: string;
  userAgent?: string;
  bounceType?: string;
  sesMessageId: string;
  timestamp: string;
  ttl: number;
}

export interface SubscriberMapping {
  email: string;
  firstName: string;
  attributes?: string;
}

export interface SequenceTrigger {
  detailType: string;
  subscriberMapping: SubscriberMapping;
}

export interface SendVariant {
  templateKey: string;
  subject: string;
}

export interface SingleSendStep {
  type: "send";
  templateKey: string;
  subject: string;
  variants?: undefined;
}

export interface VariantSendStep {
  type: "send";
  variants: SendVariant[];
  templateKey?: undefined;
  subject?: undefined;
}

export type SendStep = SingleSendStep | VariantSendStep;

export interface WaitStep {
  type: "wait";
  days?: number;
  hours?: number;
  minutes?: number;
}

export type ConditionStep =
  | {
      type: "condition";
      check: "subscriber_field_exists";
      field: string;
      value?: undefined;
      templateKey?: undefined;
      then: SequenceStep[];
      else?: SequenceStep[];
    }
  | {
      type: "condition";
      check: "subscriber_field_equals";
      field: string;
      value: string;
      templateKey?: undefined;
      then: SequenceStep[];
      else?: SequenceStep[];
    }
  | {
      type: "condition";
      check: "has_been_sent";
      templateKey: string;
      field?: undefined;
      value?: undefined;
      then: SequenceStep[];
      else?: SequenceStep[];
    };

export interface ChoiceBranch {
  value: string;
  steps: SequenceStep[];
}

export interface ChoiceStep {
  type: "choice";
  field: string;
  branches: ChoiceBranch[];
  default?: SequenceStep[];
}

export type SequenceStep = SendStep | WaitStep | ConditionStep | ChoiceStep;

export interface EventEmail {
  detailType: string;
  templateKey: string;
  subject: string;
  subscriberMapping?: SubscriberMapping;
}

export interface ExitEvent {
  detailType: string;
  subscriberMapping?: SubscriberMapping;
}

export interface SenderConfig {
  fromEmail: string;
  fromName: string;
  replyToEmail?: string;
  captureReplies?: boolean;
  forwardRepliesTo?: string;
  listUnsubscribe?: boolean;
}

export interface SequenceDefinition {
  id: string;
  sender: SenderConfig;
  transactional?: boolean;
  trigger: SequenceTrigger;
  timeoutMinutes: number;
  steps: SequenceStep[];
  events?: EventEmail[];
  exitOn?: ExitEvent[];
}

export interface SubscribeInput {
  subscriber: Subscriber;
}

export type TagsAction = "add" | "delete" | "merge";

export interface TagsInput {
  email: string;
  action: TagsAction;
  tags: string[];
}

export interface TagsResult {
  email: string;
  tags: string[];
}

export type BroadcastStatus = "draft" | "scheduled" | "sending" | "sent" | "cancelled";

export interface BroadcastFilters {
  tags?: string[];
  attributes?: Record<string, unknown>;
}

export interface BroadcastInput {
  broadcastId: string;
  templateKey: string;
  subject: string;
  sender: SenderConfig;
  filters?: BroadcastFilters;
  dryRun?: boolean;
  scheduleName?: string;
}

export interface BroadcastResult {
  broadcastId: string;
  audienceSize: number;
  dryRun: boolean;
}

export interface ScheduleBroadcastInput extends Omit<BroadcastInput, "dryRun"> {
  scheduledAt: string;
}

export interface BroadcastRecord {
  PK: "BROADCAST";
  SK: string;
  broadcastId: string;
  templateKey: string;
  subject: string;
  sender: SenderConfig;
  filters?: BroadcastFilters;
  audienceSize: number;
  sentAt: string;
  status?: BroadcastStatus;
  scheduledAt?: string;
  scheduleName?: string;
}

export interface SequenceStatsCounters {
  deliveryCount: number;
  openCount: number;
  clickCount: number;
  bounceCount: number;
  complaintCount: number;
  replyCount?: number;
  unsubscribeCount?: number;
}

export interface StepFunnelMetric {
  templateKey: string;
  subject?: string;
  deliveries: number;
  opens: number;
  clicks: number;
  bounces: number;
  complaints: number;
  unsubscribes?: number;
  openRate: number;
  clickRate: number;
}

export interface TimeSeriesPoint {
  date: string;
  delivery: number;
  open: number;
  click: number;
  bounce: number;
  complaint: number;
  reply: number;
  unsubscribe: number;
}

export interface TagItem {
  PK: string;
  SK: string;
  email: string;
  taggedAt: string;
}

export interface EmailBrandTheme {
  companyName: string;
  logoUrl?: string;
  accentColor: string;
  accentTextColor: string;
  backgroundColor: string;
  surfaceColor: string;
  textColor: string;
  mutedTextColor: string;
  borderColor: string;
  fontFamily: string;
  borderRadius: number;
  physicalAddress?: string;
  footerLinks?: Array<{ label: string; href: string }>;
}

export interface EmailTemplateSpecDocument {
  version: 1;
  name: string;
  subject: string;
  previewText?: string;
  spec: Record<string, unknown>;
  theme?: Partial<EmailBrandTheme>;
  updatedAt: string;
}

export type AiProviderId = (typeof AI_PROVIDER_IDS)[number];

export interface AiProviderConfig {
  provider: AiProviderId;
  model: string;
  apiKey?: string;
  baseUrl?: string;
  awsRegion?: string;
  awsProfile?: string;
  awsAccessKeyId?: string;
  awsSecretAccessKey?: string;
  awsSessionToken?: string;
}

export interface PluginDefinition {
  id: string;
  env?: string[];
}

export interface MailshotConfig {
  account: string;
  region: string;
  stackName: string;
  tableName: string;
  eventsTableName: string;
  templateBucketName: string;
  eventBusName: string;
  sesConfigSetName: string;
  snsTopicName: string;
  unsubscribeSecret: string;
  dataTtlDays?: number;
  broadcastMaxConcurrency?: number;
}
