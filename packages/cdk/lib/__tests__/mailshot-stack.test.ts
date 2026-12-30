import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { describe, it, expect, vi } from "vitest";
import * as cdk from "aws-cdk-lib";
import { Template } from "aws-cdk-lib/assertions";
import * as lambda from "aws-cdk-lib/aws-lambda";
import type * as nodejs from "aws-cdk-lib/aws-lambda-nodejs";
import type { Construct } from "constructs";
import type { MailshotConfig, SequenceDefinition } from "@mailshot/shared";

vi.mock("aws-cdk-lib/aws-lambda-nodejs", async () => {
  const actual = await vi.importActual<typeof nodejs>("aws-cdk-lib/aws-lambda-nodejs");
  const lambdaMod = await vi.importActual<typeof lambda>("aws-cdk-lib/aws-lambda");

  class MockNodejsFunction extends lambdaMod.Function {
    constructor(scope: Construct, id: string, props: nodejs.NodejsFunctionProps) {
      super(scope, id, {
        runtime: props.runtime ?? lambdaMod.Runtime.NODEJS_22_X,
        handler: "index.handler",
        code: lambdaMod.Code.fromInline("exports.handler = async () => {};"),
        functionName: props.functionName,
        memorySize: props.memorySize,
        timeout: props.timeout,
        environment: props.environment,
      });
    }
  }

  return {
    ...actual,
    NodejsFunction: MockNodejsFunction,
  };
});

const { MailshotStack } = await import("../mailshot-stack.js");
const { StateMachinesConstruct } = await import("../constructs/state-machines.js");

const BASE_CONFIG: MailshotConfig = {
  account: "123456789012",
  region: "us-east-1",
  stackName: "MailshotTest",
  tableName: "MailshotTestTable",
  eventsTableName: "MailshotTestEvents",
  templateBucketName: "mailshot-test-templates",
  eventBusName: "mailshot-test-bus",
  sesConfigSetName: "mailshot-test-config",
  snsTopicName: "mailshot-test-sns",
  unsubscribeSecret: "super-secret",
};

interface CfnPolicyStatement {
  Action?: string | string[];
  Effect?: string;
  Resource?: unknown;
}

function getAllPolicyStatements(template: Template): Array<{
  logicalId: string;
  roleRef?: unknown;
  statements: CfnPolicyStatement[];
}> {
  const policies = template.findResources("AWS::IAM::Policy");
  return Object.entries(policies).map(([logicalId, resource]) => {
    const props = resource.Properties as {
      Roles?: unknown[];
      PolicyDocument?: { Statement?: CfnPolicyStatement[] };
    };
    return {
      logicalId,
      roleRef: props.Roles?.[0],
      statements: props.PolicyDocument?.Statement ?? [],
    };
  });
}

function hasAction(stmt: CfnPolicyStatement, action: string): boolean {
  if (typeof stmt.Action === "string") return stmt.Action === action;
  return Array.isArray(stmt.Action) && stmt.Action.includes(action);
}

describe("MailshotStack", () => {
  it("grants ReplyHandlerFn DynamoDB read+write on main table and scopes states:StopExecution to sequence execution ARNs", () => {
    const tmpBuildDir = fs.mkdtempSync(path.join(os.tmpdir(), "mailshot-build-"));
    try {
      const tplDir = path.join(tmpBuildDir, "onboarding", "templates");
      fs.mkdirSync(tplDir, { recursive: true });
      fs.writeFileSync(path.join(tplDir, "welcome.html"), "<p>Hello</p>");

      const definitions: SequenceDefinition[] = [
        {
          id: "onboarding",
          sender: {
            fromEmail: "hi@example.com",
            fromName: "Example",
            replyToEmail: "replies@example.com",
            captureReplies: true,
            forwardRepliesTo: "team@example.com",
          },
          trigger: {
            detailType: "user.signed_up",
            subscriberMapping: {
              email: "$.detail.email",
              firstName: "$.detail.firstName",
            },
          },
          timeoutMinutes: 60,
          steps: [{ type: "send", templateKey: "onboarding/welcome", subject: "Welcome" }],
        },
      ];

      const app = new cdk.App();
      const stack = new MailshotStack(app, "MailshotTest", {
        env: { account: BASE_CONFIG.account, region: BASE_CONFIG.region },
        config: BASE_CONFIG,
        definitions,
        templateBuildDir: tmpBuildDir,
      });

      const template = Template.fromStack(stack);
      const policies = getAllPolicyStatements(template);

      // ReplyHandlerFn must have read+write permissions (GetItem + UpdateItem) on the main table
      const replyPolicy = policies.find((p) => p.logicalId.includes("ReplyHandlerFn"));
      expect(replyPolicy).toBeDefined();
      const replyMainTableStmt = replyPolicy!.statements.find(
        (s) =>
          hasAction(s, "dynamodb:GetItem") &&
          hasAction(s, "dynamodb:UpdateItem") &&
          JSON.stringify(s.Resource).includes("StorageTable"),
      );
      expect(replyMainTableStmt).toBeDefined();

      // states:StopExecution must be scoped to execution ARNs, never "*"
      const stopStatements = policies.flatMap((p) =>
        p.statements.filter((s) => hasAction(s, "states:StopExecution")),
      );
      expect(stopStatements).toHaveLength(4);
      for (const stmt of stopStatements) {
        expect(stmt.Resource).toEqual({
          "Fn::Join": [
            "",
            [
              "arn:",
              { Ref: "AWS::Partition" },
              ":states:us-east-1:123456789012:execution:MailshotTest-OnboardingSequence:*",
            ],
          ],
        });
      }
    } finally {
      fs.rmSync(tmpBuildDir, { recursive: true, force: true });
    }
  });

  it("synthesizes cleanly with zero sequences without adding empty Step Functions policies", () => {
    const app = new cdk.App();
    const stack = new MailshotStack(app, "MailshotEmpty", {
      env: { account: BASE_CONFIG.account, region: BASE_CONFIG.region },
      config: BASE_CONFIG,
      definitions: [],
    });

    const template = Template.fromStack(stack);
    const policies = getAllPolicyStatements(template);
    const stopStatements = policies.flatMap((p) =>
      p.statements.filter((s) => hasAction(s, "states:StopExecution")),
    );
    expect(stopStatements).toHaveLength(0);
  });
});

describe("StateMachinesConstruct", () => {
  it("strips both captureReplies and forwardRepliesTo from send step payloads", () => {
    const app = new cdk.App();
    const stack = new cdk.Stack(app, "SmStack", {
      env: { account: "123456789012", region: "us-east-1" },
    });

    const dummyFn = new lambda.Function(stack, "DummyFn", {
      runtime: lambda.Runtime.NODEJS_22_X,
      handler: "index.handler",
      code: lambda.Code.fromInline("exports.handler = async () => {};"),
    });

    new StateMachinesConstruct(stack, "StateMachines", {
      stackName: "MailshotTest",
      sendEmailFn: dummyFn,
      checkConditionFn: dummyFn,
      sequences: [
        {
          id: "outreach",
          sender: {
            fromEmail: "hi@example.com",
            fromName: "Example",
            replyToEmail: "replies@example.com",
            captureReplies: true,
            forwardRepliesTo: "inbox@example.com",
          },
          trigger: {
            detailType: "lead.created",
            subscriberMapping: { email: "$.detail.email", firstName: "$.detail.firstName" },
          },
          timeoutMinutes: 120,
          steps: [
            { type: "send", templateKey: "outreach/intro", subject: "Hello" },
            {
              type: "send",
              variants: [
                { templateKey: "outreach/a", subject: "A" },
                { templateKey: "outreach/b", subject: "B" },
              ],
            },
            {
              type: "condition",
              check: "has_been_sent",
              templateKey: "outreach/intro",
              then: [{ type: "wait", hours: 1 }],
            },
          ],
        },
      ],
    });

    const template = Template.fromStack(stack);
    const machines = Object.values(template.findResources("AWS::StepFunctions::StateMachine"));
    expect(machines).toHaveLength(1);

    const defString = JSON.stringify(machines[0].Properties.DefinitionString);
    expect(defString).not.toContain("captureReplies");
    expect(defString).not.toContain("forwardRepliesTo");
    expect(defString).toContain("replies@example.com");
    expect(defString).toContain("outreach/intro");
    expect(defString).toContain("outreach/a");
    expect(defString).toContain("has_been_sent");
  });
});
