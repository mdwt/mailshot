import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { S3Client } from "@aws-sdk/client-s3";
import { SFNClient } from "@aws-sdk/client-sfn";
import { EventBridgeClient } from "@aws-sdk/client-eventbridge";
import { LambdaClient } from "@aws-sdk/client-lambda";
import { SchedulerClient } from "@aws-sdk/client-scheduler";
import { SESv2Client } from "@aws-sdk/client-sesv2";
import { STSClient } from "@aws-sdk/client-sts";
import { CloudFormationClient } from "@aws-sdk/client-cloudformation";
import { buildAwsClientOptions } from "./config.js";
import type { MailshotAdminConfig } from "./config.js";
import { SubscribersService } from "./subscribers.js";
import { TagsService } from "./tags.js";
import { BroadcastsService } from "./broadcasts.js";
import { EngagementService } from "./engagement.js";
import { TemplatesService } from "./templates.js";
import { SuppressionService } from "./suppression.js";
import { SequencesService } from "./sequences.js";
import { BrandService } from "./brand.js";
import { SystemService } from "./system.js";

/**
 * Full Mailshot control-plane SDK used by Mailshot Studio, MCP server, and admin scripts.
 * Single source of truth for all DynamoDB, S3, SES, Step Functions, EventBridge, and Scheduler queries.
 */
export class MailshotAdmin {
  public readonly config: MailshotAdminConfig;
  public readonly subscribers: SubscribersService;
  public readonly tags: TagsService;
  public readonly broadcasts: BroadcastsService;
  public readonly engagement: EngagementService;
  public readonly templates: TemplatesService;
  public readonly suppression: SuppressionService;
  public readonly sequences: SequencesService;
  public readonly brand: BrandService;
  public readonly system: SystemService;

  constructor(config: MailshotAdminConfig) {
    this.config = config;
    const aws = buildAwsClientOptions(config);

    const dynamo = new DynamoDBClient(aws);
    const s3 = new S3Client(aws);
    const sfn = new SFNClient(aws);
    const eb = new EventBridgeClient(aws);
    const lambda = new LambdaClient(aws);
    const scheduler = new SchedulerClient(aws);
    const ses = new SESv2Client(aws);
    const sts = new STSClient(aws);
    const cfn = new CloudFormationClient(aws);

    this.subscribers = new SubscribersService(config, dynamo, sfn);
    this.tags = new TagsService(config, dynamo, lambda);
    this.broadcasts = new BroadcastsService(config, dynamo, lambda, scheduler);
    this.engagement = new EngagementService(config, dynamo);
    this.templates = new TemplatesService(config, s3, dynamo, ses);
    this.suppression = new SuppressionService(config, dynamo, ses);
    this.sequences = new SequencesService(config, s3, sfn, eb, dynamo);
    this.brand = new BrandService(config, dynamo);
    this.system = new SystemService(config, sts, cfn, ses);
  }
}

export * from "./config.js";
export * from "./subscribers.js";
export * from "./tags.js";
export * from "./broadcasts.js";
export * from "./engagement.js";
export * from "./templates.js";
export * from "./suppression.js";
export * from "./sequences.js";
export * from "./brand.js";
export * from "./system.js";
export type { PageResult, OffsetPageResult } from "./pagination.js";
export { encodeCursor, decodeCursor } from "./pagination.js";
