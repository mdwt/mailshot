import { type S3Client, ListObjectsV2Command, GetObjectCommand } from "@aws-sdk/client-s3";
import {
  type SFNClient,
  ListStateMachinesCommand,
  DescribeStateMachineCommand,
  ListExecutionsCommand,
  StopExecutionCommand,
  ExecutionStatus,
} from "@aws-sdk/client-sfn";
import {
  type EventBridgeClient,
  ListRulesCommand,
  DescribeRuleCommand,
  ListTargetsByRuleCommand,
} from "@aws-sdk/client-eventbridge";
import {
  type DynamoDBClient,
  QueryCommand,
  BatchGetItemCommand,
  TransactWriteItemsCommand,
  type AttributeValue,
} from "@aws-sdk/client-dynamodb";
import { marshall, unmarshall } from "@aws-sdk/util-dynamodb";
import {
  pascalCase,
  unpascalCase,
  secondsToDuration,
  executionSK,
  subscriberPK,
  statsPK,
  STATS_COUNTERS_SK,
  emptyCounters,
} from "@mailshot/shared";
import type {
  ConditionStep,
  SequenceDefinition,
  SequenceStep,
  SendVariant,
  SenderConfig,
  SubscriberMapping,
  EventEmail,
  SequenceStatsCounters,
} from "@mailshot/shared";
import type { MailshotAdminConfig } from "./config.js";

export interface SequenceInfo {
  sequenceId: string;
  stateMachineArn?: string;
  templateKeys: string[];
  activeExecutionCount: number;
  counters: SequenceStatsCounters;
}

export interface SequenceSubscriber {
  email: string;
  executionArn: string;
  startedAt: string;
  transactional?: boolean;
}

export interface ExportedSequence {
  definition: SequenceDefinition;
  templates: Array<{ key: string; html: string }>;
  warnings: string[];
}

export interface FailedExecutionSummary {
  executionArn?: string;
  name?: string;
  startDate?: string;
  stopDate?: string;
  status?: string;
}

interface AslChoiceRule {
  BooleanEquals?: boolean;
  StringEquals?: string;
  Variable?: string;
  Next?: string;
}

interface AslParameters {
  action?: string;
  sender?: SenderConfig;
  variants?: SendVariant[];
  templateKey?: string;
  "templateKey.$"?: string;
  subject?: string;
  "subject.$"?: string;
  check?: string;
  "check.$"?: string;
  field?: string;
  value?: string;
}

interface AslState {
  Next?: string;
  Default?: string;
  Seconds?: number;
  Parameters?: AslParameters;
  Choices?: AslChoiceRule[];
}

interface AslDefinition {
  TimeoutSeconds?: number;
  States?: Record<string, AslState>;
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function isAwsError(err: unknown, name: string): boolean {
  return typeof err === "object" && err !== null && (err as { name?: unknown }).name === name;
}

function parseConditionCheck(raw: string | undefined): ConditionStep["check"] {
  if (
    raw === "has_been_sent" ||
    raw === "subscriber_field_exists" ||
    raw === "subscriber_field_equals"
  ) {
    return raw;
  }
  return "subscriber_field_exists";
}

function parseSteps(
  states: Record<string, AslState>,
  currentStateName: string | undefined,
  prefix: string,
  stopAtState?: string,
): SequenceStep[] {
  const steps: SequenceStep[] = [];
  let current = currentStateName;

  while (current && current !== stopAtState) {
    const state = states[current];
    if (!state) break;
    const name = current;

    const sendMatch = name.match(new RegExp(`^${escapeRegex(prefix)}-Send(\\d+)$`));
    if (sendMatch) {
      const params = state.Parameters ?? {};
      if (Array.isArray(params.variants) && params.variants.length > 0) {
        steps.push({ type: "send", variants: params.variants });
      } else {
        steps.push({
          type: "send",
          templateKey: params.templateKey ?? params["templateKey.$"] ?? "",
          subject: params.subject ?? params["subject.$"] ?? "",
        });
      }
      current = state.Next;
      continue;
    }

    const waitMatch = name.match(new RegExp(`^${escapeRegex(prefix)}-Wait(\\d+)$`));
    if (waitMatch) {
      const secs = state.Seconds ?? 0;
      steps.push({ type: "wait", ...secondsToDuration(secs) });
      current = state.Next;
      continue;
    }

    const checkMatch = name.match(new RegExp(`^${escapeRegex(prefix)}-Check(\\d+)$`));
    if (checkMatch) {
      const n = checkMatch[1];
      const params = state.Parameters ?? {};
      const condChoice = state.Next ? states[state.Next] : undefined;
      const mergeStateName = `${prefix}-CondMerge${n}`;

      let thenTarget: string | undefined;
      const elseTarget: string | undefined = condChoice?.Default;
      for (const rule of condChoice?.Choices ?? []) {
        if (rule.BooleanEquals === true) thenTarget = rule.Next;
      }

      const thenSteps = parseSteps(states, thenTarget, prefix, mergeStateName);
      const elseSteps = parseSteps(states, elseTarget, prefix, mergeStateName);
      const check = parseConditionCheck(params.check ?? params["check.$"]);
      const elseBranch = elseSteps.length > 0 ? { else: elseSteps } : {};

      let step: ConditionStep;
      switch (check) {
        case "has_been_sent":
          step = {
            type: "condition",
            check: "has_been_sent",
            templateKey: params.templateKey ?? "",
            then: thenSteps,
            ...elseBranch,
          };
          break;
        case "subscriber_field_equals":
          step = {
            type: "condition",
            check: "subscriber_field_equals",
            field: params.field ?? "",
            value: params.value ?? "",
            then: thenSteps,
            ...elseBranch,
          };
          break;
        case "subscriber_field_exists":
          step = {
            type: "condition",
            check: "subscriber_field_exists",
            field: params.field ?? "",
            then: thenSteps,
            ...elseBranch,
          };
          break;
        default: {
          const _exhaustive: never = check;
          throw new Error(`Unsupported condition check: ${String(_exhaustive)}`);
        }
      }

      steps.push(step);
      current = states[mergeStateName]?.Next;
      continue;
    }

    const choiceMatch = name.match(new RegExp(`^${escapeRegex(prefix)}-Choice(\\d+)$`));
    if (choiceMatch) {
      const n = choiceMatch[1];
      const mergeStateName = `${prefix}-ChoiceMerge${n}`;
      const choices = state.Choices ?? [];
      const field = choices[0]?.Variable ?? "";

      const branches: Array<{ value: string; steps: SequenceStep[] }> = [];
      for (const rule of choices) {
        if (rule.StringEquals !== undefined) {
          branches.push({
            value: rule.StringEquals,
            steps: parseSteps(states, rule.Next, prefix, mergeStateName),
          });
        }
      }

      let defaultSteps: SequenceStep[] | undefined;
      if (state.Default) {
        const parsed = parseSteps(states, state.Default, prefix, mergeStateName);
        if (parsed.length > 0) defaultSteps = parsed;
      }

      const step: SequenceStep = { type: "choice", field, branches };
      if (defaultSteps) step.default = defaultSteps;

      steps.push(step);
      current = states[mergeStateName]?.Next;
      continue;
    }

    if (
      name.includes("Complete") ||
      name.includes("Done") ||
      name.includes("Merge") ||
      name.includes("Pass")
    ) {
      break;
    }

    current = state.Next;
  }

  return steps;
}

function parseInputTransformer(
  inputPathsMap: Record<string, string> | undefined,
  inputTemplate: string | undefined,
): SubscriberMapping | undefined {
  if (!inputPathsMap || !inputTemplate) return undefined;
  try {
    const mapping: SubscriberMapping = {
      email: "$.detail.email",
      firstName: "$.detail.firstName",
    };

    const emailMatch = inputTemplate.match(/"email"\s*:\s*<([^>]+)>/);
    if (emailMatch && inputPathsMap[emailMatch[1]]) mapping.email = inputPathsMap[emailMatch[1]];

    const firstNameMatch = inputTemplate.match(/"firstName"\s*:\s*<([^>]+)>/);
    if (firstNameMatch && inputPathsMap[firstNameMatch[1]]) {
      mapping.firstName = inputPathsMap[firstNameMatch[1]];
    }

    const attributesMatch = inputTemplate.match(/"attributes"\s*:\s*<([^>]+)>/);
    if (attributesMatch && inputPathsMap[attributesMatch[1]]) {
      mapping.attributes = inputPathsMap[attributesMatch[1]];
    }

    return mapping;
  } catch {
    return undefined;
  }
}

export class SequencesService {
  constructor(
    private readonly config: MailshotAdminConfig,
    private readonly s3: S3Client,
    private readonly sfn: SFNClient,
    private readonly eb: EventBridgeClient,
    private readonly dynamo: DynamoDBClient,
  ) {}

  private async listAllStateMachines(): Promise<
    Array<{ name?: string; stateMachineArn?: string }>
  > {
    const stateMachines: Array<{ name?: string; stateMachineArn?: string }> = [];
    let nextToken: string | undefined;

    do {
      const res = await this.sfn.send(new ListStateMachinesCommand(nextToken ? { nextToken } : {}));
      stateMachines.push(...(res.stateMachines ?? []));
      nextToken = res.nextToken;
    } while (nextToken);

    return stateMachines;
  }

  private async listAllS3Keys(prefix: string): Promise<string[]> {
    const keys: string[] = [];
    let continuationToken: string | undefined;

    do {
      const res = await this.s3.send(
        new ListObjectsV2Command({
          Bucket: this.config.templateBucketName,
          Prefix: prefix,
          ...(continuationToken ? { ContinuationToken: continuationToken } : {}),
        }),
      );
      for (const obj of res.Contents ?? []) {
        if (obj.Key) keys.push(obj.Key);
      }
      continuationToken = res.IsTruncated ? res.NextContinuationToken : undefined;
    } while (continuationToken);

    return keys;
  }

  private async countActiveExecutions(sequenceId: string): Promise<number> {
    let total = 0;
    let lastKey: Record<string, AttributeValue> | undefined;

    do {
      const res = await this.dynamo.send(
        new QueryCommand({
          TableName: this.config.tableName,
          KeyConditionExpression: "PK = :pk",
          ExpressionAttributeValues: marshall({ ":pk": executionSK(sequenceId) }),
          Select: "COUNT",
          ...(lastKey ? { ExclusiveStartKey: lastKey } : {}),
        }),
      );
      total += res.Count ?? 0;
      lastKey = res.LastEvaluatedKey;
    } while (lastKey);

    return total;
  }

  async list(): Promise<SequenceInfo[]> {
    const listTopPrefixes = async (): Promise<string[]> => {
      const prefixes: string[] = [];
      let continuationToken: string | undefined;

      do {
        const res = await this.s3.send(
          new ListObjectsV2Command({
            Bucket: this.config.templateBucketName,
            Delimiter: "/",
            ...(continuationToken ? { ContinuationToken: continuationToken } : {}),
          }),
        );
        for (const prefix of res.CommonPrefixes ?? []) {
          const sequenceId = prefix.Prefix?.replace(/\/$/, "");
          if (sequenceId && sequenceId !== "broadcasts" && !sequenceId.startsWith("_")) {
            prefixes.push(sequenceId);
          }
        }
        continuationToken = res.IsTruncated ? res.NextContinuationToken : undefined;
      } while (continuationToken);

      return prefixes;
    };

    const [s3SequenceIds, stateMachines] = await Promise.all([
      listTopPrefixes(),
      this.listAllStateMachines(),
    ]);

    const s3Sequences = new Map<string, string[]>();
    for (const sequenceId of s3SequenceIds) {
      s3Sequences.set(sequenceId, []);
    }

    await Promise.all(
      [...s3Sequences.keys()].map(async (sequenceId) => {
        const allKeys = await this.listAllS3Keys(`${sequenceId}/`);
        const keys = allKeys
          .filter((k) => k.endsWith(".html"))
          .map((k) => k.replace(/\.html$/, ""));
        s3Sequences.set(sequenceId, keys);
      }),
    );

    const smMap = new Map<string, string>();
    const stackPrefix = `${this.config.stackName}-`;
    for (const sm of stateMachines) {
      if (!sm.name?.endsWith("Sequence") || !sm.stateMachineArn) continue;
      if (sm.name.startsWith(stackPrefix)) {
        const pascal = sm.name.slice(stackPrefix.length).replace(/Sequence$/, "");
        smMap.set(unpascalCase(pascal), sm.stateMachineArn);
      } else if (!sm.name.includes("-")) {
        // Legacy pre-prefix state machine: only claim it if our stack's S3 bucket owns its templates
        const legacyId = unpascalCase(sm.name.replace(/Sequence$/, ""));
        if (s3Sequences.has(legacyId)) {
          smMap.set(legacyId, sm.stateMachineArn);
        }
      }
    }

    const allIds = [...new Set([...s3Sequences.keys(), ...smMap.keys()])].sort();
    const results: SequenceInfo[] = allIds.map((sequenceId) => ({
      sequenceId,
      stateMachineArn: smMap.get(sequenceId),
      templateKeys: s3Sequences.get(sequenceId) ?? [],
      activeExecutionCount: 0,
      counters: emptyCounters(),
    }));

    await Promise.all(
      results.map(async (info) => {
        info.activeExecutionCount = await this.countActiveExecutions(info.sequenceId);
      }),
    );

    for (let i = 0; i < results.length; i += 100) {
      const chunk = results.slice(i, i + 100);
      const res = await this.dynamo.send(
        new BatchGetItemCommand({
          RequestItems: {
            [this.config.tableName]: {
              Keys: chunk.map((c) =>
                marshall({ PK: statsPK(c.sequenceId), SK: STATS_COUNTERS_SK }),
              ),
            },
          },
        }),
      );
      const bySeq = new Map<string, SequenceStatsCounters>();
      for (const raw of res.Responses?.[this.config.tableName] ?? []) {
        const item = unmarshall(raw);
        if (typeof item.sequenceId === "string") {
          bySeq.set(item.sequenceId, {
            deliveryCount: Number(item.deliveryCount ?? 0),
            openCount: Number(item.openCount ?? 0),
            clickCount: Number(item.clickCount ?? 0),
            bounceCount: Number(item.bounceCount ?? 0),
            complaintCount: Number(item.complaintCount ?? 0),
            replyCount: Number(item.replyCount ?? 0),
            unsubscribeCount: Number(item.unsubscribeCount ?? 0),
          });
        }
      }
      for (const c of chunk) {
        c.counters = bySeq.get(c.sequenceId) ?? emptyCounters();
      }
    }

    return results;
  }

  async listSubscribers(
    sequenceId: string,
    limit: number = 50,
  ): Promise<{ sequenceId: string; activeCount: number; subscribers: SequenceSubscriber[] }> {
    const result = await this.dynamo.send(
      new QueryCommand({
        TableName: this.config.tableName,
        KeyConditionExpression: "PK = :pk",
        ExpressionAttributeValues: marshall({ ":pk": executionSK(sequenceId) }),
        Limit: limit,
      }),
    );

    const subscribers: SequenceSubscriber[] = (result.Items ?? []).map((raw) => {
      const item = unmarshall(raw);
      return {
        email: String(item.email),
        executionArn: String(item.executionArn),
        startedAt: String(item.startedAt),
        transactional: typeof item.transactional === "boolean" ? item.transactional : undefined,
      };
    });

    subscribers.sort((a, b) => b.startedAt.localeCompare(a.startedAt));
    return { sequenceId, activeCount: subscribers.length, subscribers };
  }

  async stopExecution(
    email: string,
    sequenceId: string,
    executionArn: string,
  ): Promise<{ stopped: true }> {
    try {
      await this.sfn.send(
        new StopExecutionCommand({
          executionArn,
          cause: "Stopped manually via Mailshot SDK",
        }),
      );
    } catch (err) {
      if (!isAwsError(err, "ExecutionDoesNotExist")) {
        throw err;
      }
    }

    await this.dynamo.send(
      new TransactWriteItemsCommand({
        TransactItems: [
          {
            Delete: {
              TableName: this.config.tableName,
              Key: marshall({ PK: subscriberPK(email), SK: executionSK(sequenceId) }),
            },
          },
          {
            Delete: {
              TableName: this.config.tableName,
              Key: marshall({ PK: executionSK(sequenceId), SK: subscriberPK(email) }),
            },
          },
        ],
      }),
    );

    return { stopped: true };
  }

  async getFailedExecutions(
    stateMachineArn: string,
    options?: { startDate?: string; limit?: number },
  ): Promise<FailedExecutionSummary[]> {
    const result = await this.sfn.send(
      new ListExecutionsCommand({
        stateMachineArn,
        statusFilter: ExecutionStatus.FAILED,
        maxResults: Math.min(options?.limit ?? 20, 100),
      }),
    );

    return (result.executions ?? [])
      .filter((e) => {
        if (!options?.startDate) return true;
        return e.startDate ? e.startDate >= new Date(options.startDate) : false;
      })
      .map((e) => ({
        executionArn: e.executionArn,
        name: e.name,
        startDate: e.startDate?.toISOString(),
        stopDate: e.stopDate?.toISOString(),
        status: e.status,
      }));
  }

  async export(sequenceId: string): Promise<ExportedSequence> {
    const warnings: string[] = [];
    const prefix = pascalCase(sequenceId);
    const fullName = `${this.config.stackName}-${prefix}Sequence`;
    const shortName = `${prefix}Sequence`;

    const stateMachines = await this.listAllStateMachines();
    const smEntry = stateMachines.find((sm) => sm.name === fullName || sm.name === shortName);
    if (!smEntry?.stateMachineArn) {
      throw new Error(`State machine '${fullName}' not found. Is the sequence deployed?`);
    }

    const smDetail = await this.sfn.send(
      new DescribeStateMachineCommand({ stateMachineArn: smEntry.stateMachineArn }),
    );
    const asl = JSON.parse(smDetail.definition ?? "{}") as AslDefinition;
    const states = asl.States ?? {};

    const timeoutMinutes = asl.TimeoutSeconds ? Math.round(asl.TimeoutSeconds / 60) : 43200;
    const registerState = states[`${prefix}-Register`];
    const firstStepName = registerState?.Next;
    const steps = parseSteps(states, firstStepName, prefix);

    let sender: SenderConfig = { fromEmail: "", fromName: "" };
    for (const state of Object.values(states)) {
      const params = state.Parameters;
      if (params?.action === "send" && params.sender) {
        sender = params.sender;
        break;
      }
    }
    if (!sender.fromEmail) {
      warnings.push("Could not extract sender config from state machine. Add sender manually.");
    }

    let detailType = `${sequenceId}.trigger`;
    let subscriberMapping: SubscriberMapping = {
      email: "$.detail.email",
      firstName: "$.detail.firstName",
      attributes: "$.detail",
    };
    const events: EventEmail[] = [];

    try {
      const rulesResult = await this.eb.send(
        new ListRulesCommand({
          EventBusName: this.config.eventBusName,
          NamePrefix: `${sequenceId}-`,
        }),
      );

      for (const rule of rulesResult.Rules ?? []) {
        const targetsResult = await this.eb.send(
          new ListTargetsByRuleCommand({
            Rule: rule.Name,
            EventBusName: this.config.eventBusName,
          }),
        );

        const sfnTarget = (targetsResult.Targets ?? []).find((t) =>
          t.Arn?.includes(":stateMachine:"),
        );
        if (sfnTarget) {
          const ruleDetail = await this.eb.send(
            new DescribeRuleCommand({ Name: rule.Name, EventBusName: this.config.eventBusName }),
          );
          const pattern = ruleDetail.EventPattern
            ? (JSON.parse(ruleDetail.EventPattern) as { "detail-type"?: string[] })
            : {};
          if (pattern["detail-type"]?.[0]) detailType = pattern["detail-type"][0];
          const parsed = parseInputTransformer(
            sfnTarget.InputTransformer?.InputPathsMap,
            sfnTarget.InputTransformer?.InputTemplate,
          );
          if (parsed) subscriberMapping = parsed;
          continue;
        }

        const lambdaTarget = (targetsResult.Targets ?? []).find(
          (t) => t.Arn?.includes(":function:") && !t.Arn?.includes(":stateMachine:"),
        );
        if (lambdaTarget?.InputTransformer?.InputTemplate) {
          const ruleDetail = await this.eb.send(
            new DescribeRuleCommand({ Name: rule.Name, EventBusName: this.config.eventBusName }),
          );
          const pattern = ruleDetail.EventPattern
            ? (JSON.parse(ruleDetail.EventPattern) as { "detail-type"?: string[] })
            : {};
          const evtDetailType = pattern["detail-type"]?.[0];
          const tpl = lambdaTarget.InputTransformer.InputTemplate;
          const tk = tpl.match(/"templateKey"\s*:\s*"([^"]+)"/)?.[1] ?? "";
          const subj = tpl.match(/"subject"\s*:\s*"([^"]+)"/)?.[1] ?? "";
          if (evtDetailType && tk) {
            events.push({ detailType: evtDetailType, templateKey: tk, subject: subj });
          }
        }
      }
    } catch (err) {
      warnings.push(
        `Could not inspect EventBridge rules: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    const templates: Array<{ key: string; html: string }> = [];
    try {
      const s3Keys = await this.listAllS3Keys(`${sequenceId}/`);
      for (const key of s3Keys) {
        if (key.endsWith(".html")) {
          const r = await this.s3.send(
            new GetObjectCommand({ Bucket: this.config.templateBucketName, Key: key }),
          );
          templates.push({
            key: key.replace(/\.html$/, ""),
            html: (await r.Body?.transformToString()) ?? "",
          });
        }
      }
    } catch (err) {
      warnings.push(
        `Could not fetch templates from S3: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    const definition: SequenceDefinition = {
      id: sequenceId,
      sender,
      trigger: { detailType, subscriberMapping },
      timeoutMinutes,
      steps,
      ...(events.length > 0 ? { events } : {}),
    };

    return { definition, templates, warnings };
  }
}
