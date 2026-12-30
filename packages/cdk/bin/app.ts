#!/usr/bin/env node
import "source-map-support/register";
import * as path from "node:path";
import * as fs from "node:fs";
import * as cdk from "aws-cdk-lib";
import { parseEnvContent, parsePositiveInt, type MailshotConfig } from "@mailshot/shared";
import { MailshotStack } from "../lib/mailshot-stack.js";
import { loadSequenceConfigs } from "../lib/load-sequences.js";

const envPath = path.join(__dirname, "../../../.env");
if (fs.existsSync(envPath)) {
  const parsed = parseEnvContent(fs.readFileSync(envPath, "utf-8"));
  for (const [key, value] of Object.entries(parsed)) {
    if (!(key in process.env)) {
      process.env[key] = value;
    }
  }
}

function required(name: string): string {
  const val = process.env[name];
  if (!val) {
    throw new Error(
      `Missing environment variable ${name}. Copy .env.example to .env and fill in your values.`,
    );
  }
  return val;
}

const config: MailshotConfig = {
  account: required("ACCOUNT"),
  region: required("REGION"),
  stackName: required("STACK_NAME"),
  tableName: required("TABLE_NAME"),
  eventsTableName: required("EVENTS_TABLE_NAME"),
  templateBucketName: required("TEMPLATE_BUCKET_NAME"),
  eventBusName: required("EVENT_BUS_NAME"),
  sesConfigSetName: required("SES_CONFIG_SET_NAME"),
  snsTopicName: required("SNS_TOPIC_NAME"),
  unsubscribeSecret: required("UNSUBSCRIBE_SECRET"),
  dataTtlDays: parsePositiveInt(process.env.DATA_TTL_DAYS),
  broadcastMaxConcurrency: parsePositiveInt(process.env.BROADCAST_MAX_CONCURRENCY),
};

const definitions = loadSequenceConfigs();

const app = new cdk.App();

new MailshotStack(app, config.stackName, {
  env: {
    account: config.account,
    region: config.region,
  },
  config,
  definitions,
  templateBuildDir: path.resolve(__dirname, "../../build"),
});
