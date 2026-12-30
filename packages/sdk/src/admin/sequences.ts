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
} from "@mailshot/shared";
import type {
  SequenceDefinition,
  SequenceStep,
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

function emptyCounters(): SequenceStatsCounters {
  return {
    deliveryCount: 0,
    openCount: 0,
    clickCount: 0,
    bounceCount: 0,
    complaintCount: 0,
    replyCount: 0,
    unsubscribeCount: 0,
  };
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/* eslint-disable @typescript-eslint/no-explicit-any */
function parseSteps(
  states: Record<string, any>,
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
      const condChoice = states[state.Next];
      const mergeStateName = `${prefix}-CondMerge${n}`;

      let thenTarget: string | undefined;
      const elseTarget: string | undefined = condChoice?.Default;
      for (const rule of condChoice?.Choices ?? []) {
        if (rule.BooleanEquals === true) thenTarget = rule.Next;
      }

      const thenSteps = parseSteps(states, thenTarget, prefix, mergeStateName);
      const elseSteps = parseSteps(states, elseTarget, prefix, mergeStateName);

      const step: SequenceStep = {
        type: "condition",
        check: params.check ?? params["check.$"] ?? "subscriber_field_exists",
        then: thenSteps,
      };
      if (params.field !== undefined) step.field = params.field;
      if (params.value !== undefined) step.value = params.value;
      if (params.templateKey !== undefined) step.templateKey = params.templateKey;
      if (elseSteps.length > 0) step.else = elseSteps;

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
/* eslint-enable @typescript-eslint/no-explicit-any */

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

  async list(): Promise<SequenceInfo[]> {
    const [s3Result, smResult] = await Promise.all([
      this.s3.send(
        new ListObjectsV2Command({
          Bucket: this.config.templateBucketName,
          Delimiter: "/",
        }),
      ),
      this.sfn.send(new ListStateMachinesCommand({})),
    ]);

    const s3Sequences = new Map<string, string[]>();
    for (const prefix of s3Result.CommonPrefixes ?? []) {
      const sequenceId = prefix.Prefix?.replace(/\/$/, "");
      if (sequenceId && sequenceId !== "broadcasts" && !sequenceId.startsWith("_")) {
        s3Sequences.set(sequenceId, []);
      }
    }

    await Promise.all(
      [...s3Sequences.keys()].map(async (sequenceId) => {
        const templatesResult = await this.s3.send(
          new ListObjectsV2Command({
            Bucket: this.config.templateBucketName,
            Prefix: `${sequenceId}/`,
          }),
        );
        const keys = (templatesResult.Contents ?? [])
          .map((obj) => obj.Key ?? "")
          .filter((k) => k.endsWith(".html"))
          .map((k) => k.replace(/\.html$/, ""));
        s3Sequences.set(sequenceId, keys);
      }),
    );

    const smMap = new Map<string, string>();
    const stackPrefix = `${this.config.stackName}-`;
    for (const sm of smResult.stateMachines ?? []) {
      if (!sm.name?.endsWith("Sequence")) continue;
      if (sm.name.startsWith(stackPrefix)) {
        const pascal = sm.name.slice(stackPrefix.length).replace(/Sequence$/, "");
        smMap.set(unpascalCase(pascal), sm.stateMachineArn!);
      } else if (!sm.name.includes("-")) {
        // Legacy pre-prefix state machine: only claim it if our stack's S3 bucket owns its templates
        const legacyId = unpascalCase(sm.name.replace(/Sequence$/, ""));
        if (s3Sequences.has(legacyId)) {
          smMap.set(legacyId, sm.stateMachineArn!);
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

    // Populate active counts + stats counters
    await Promise.all(
      results.map(async (info) => {
        const r = await this.dynamo.send(
          new QueryCommand({
            TableName: this.config.tableName,
            KeyConditionExpression: "PK = :pk",
            ExpressionAttributeValues: marshall({ ":pk": executionSK(info.sequenceId) }),
            Select: "COUNT",
          }),
        );
        info.activeExecutionCount = r.Count ?? 0;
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
    } catch {
      // Execution may already be terminated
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

    const smList = await this.sfn.send(new ListStateMachinesCommand({}));
    const smEntry = (smList.stateMachines ?? []).find(
      (sm) => sm.name === fullName || sm.name === shortName,
    );
    if (!smEntry) {
      throw new Error(`State machine '${fullName}' not found. Is the sequence deployed?`);
    }

    const smDetail = await this.sfn.send(
      new DescribeStateMachineCommand({ stateMachineArn: smEntry.stateMachineArn }),
    );
    const asl = JSON.parse(smDetail.definition ?? "{}") as {
      TimeoutSeconds?: number;
      States: Record<string, Record<string, unknown>>;
    };

    const timeoutMinutes = asl.TimeoutSeconds ? Math.round(asl.TimeoutSeconds / 60) : 43200;
    const registerState = asl.States[`${prefix}-Register`];
    const firstStepName = registerState?.Next as string | undefined;
    const steps = parseSteps(asl.States, firstStepName, prefix);

    let sender: SenderConfig = { fromEmail: "", fromName: "" };
    for (const state of Object.values(asl.States)) {
      const params = state.Parameters as Record<string, unknown> | undefined;
      if (params?.action === "send" && params?.sender) {
        sender = params.sender as SenderConfig;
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
      const templatesResult = await this.s3.send(
        new ListObjectsV2Command({
          Bucket: this.config.templateBucketName,
          Prefix: `${sequenceId}/`,
        }),
      );
      for (const obj of templatesResult.Contents ?? []) {
        if (obj.Key?.endsWith(".html")) {
          const r = await this.s3.send(
            new GetObjectCommand({ Bucket: this.config.templateBucketName, Key: obj.Key }),
          );
          templates.push({
            key: obj.Key.replace(/\.html$/, ""),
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
