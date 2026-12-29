#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { MailshotAdmin } from "@mailshot/sdk/admin";
import type { BroadcastFilters, BroadcastInput } from "@mailshot/shared";
import { z } from "zod";
import { version } from "../package.json";
import { resolveConfig } from "./config.js";
import { syncSkills } from "./tools/skills.js";

const config = resolveConfig();
const admin = new MailshotAdmin(config);

const server = new McpServer({
  name: "mailshot",
  version,
});

function buildBroadcastPayload(params: {
  broadcastId: string;
  templateKey: string;
  subject: string;
  senderFromEmail: string;
  senderFromName: string;
  senderReplyToEmail?: string;
  listUnsubscribe?: boolean;
  filterTags?: string[];
  filterAttributes?: Record<string, unknown>;
}): Omit<BroadcastInput, "dryRun" | "scheduleName"> {
  const filters: BroadcastFilters = {};
  if (params.filterTags && params.filterTags.length > 0) {
    filters.tags = params.filterTags;
  }
  if (params.filterAttributes && Object.keys(params.filterAttributes).length > 0) {
    filters.attributes = params.filterAttributes;
  }

  return {
    broadcastId: params.broadcastId,
    templateKey: params.templateKey,
    subject: params.subject,
    sender: {
      fromEmail: params.senderFromEmail,
      fromName: params.senderFromName,
      ...(params.senderReplyToEmail ? { replyToEmail: params.senderReplyToEmail } : {}),
      ...(params.listUnsubscribe === false ? { listUnsubscribe: false } : {}),
    },
    ...(Object.keys(filters).length > 0 ? { filters } : {}),
  };
}

// ── Subscriber management ──────────────────────────────────────────────────

server.registerTool(
  "get_subscriber",
  {
    description: "Get subscriber profile, active executions, and recent send log",
    inputSchema: { email: z.string().email() },
  },
  async ({ email }) => ({
    content: [{ type: "text", text: JSON.stringify(await admin.subscribers.get(email), null, 2) }],
  }),
);

server.registerTool(
  "list_subscribers",
  {
    description: "List subscriber profiles, optionally filtered by status",
    inputSchema: {
      status: z.enum(["active", "unsubscribed", "suppressed", "all"]).optional().default("all"),
      limit: z.number().int().min(1).max(100).optional().default(20),
    },
  },
  async ({ status, limit }) => ({
    content: [
      {
        type: "text",
        text: JSON.stringify(await admin.subscribers.list(status, limit), null, 2),
      },
    ],
  }),
);

server.registerTool(
  "update_subscriber",
  {
    description: "Update attribute values on a subscriber profile",
    inputSchema: {
      email: z.string().email(),
      attributes: z.record(z.unknown()),
    },
  },
  async ({ email, attributes }) => ({
    content: [
      {
        type: "text",
        text: JSON.stringify(await admin.subscribers.update(email, attributes), null, 2),
      },
    ],
  }),
);

server.registerTool(
  "delete_subscriber",
  {
    description: "Remove all records for a subscriber across both tables",
    inputSchema: { email: z.string().email() },
  },
  async ({ email }) => ({
    content: [
      {
        type: "text",
        text: JSON.stringify(await admin.subscribers.delete(email), null, 2),
      },
    ],
  }),
);

server.registerTool(
  "unsubscribe_subscriber",
  {
    description: "Set subscriber as unsubscribed and stop all active executions",
    inputSchema: { email: z.string().email() },
  },
  async ({ email }) => ({
    content: [
      {
        type: "text",
        text: JSON.stringify(await admin.subscribers.unsubscribe(email), null, 2),
      },
    ],
  }),
);

server.registerTool(
  "resubscribe_subscriber",
  {
    description: "Clear unsubscribe flag on a subscriber",
    inputSchema: { email: z.string().email() },
  },
  async ({ email }) => ({
    content: [
      {
        type: "text",
        text: JSON.stringify(await admin.subscribers.resubscribe(email), null, 2),
      },
    ],
  }),
);

// ── Suppression management ─────────────────────────────────────────────────

server.registerTool(
  "list_suppressed",
  {
    description: "List suppressed subscribers",
    inputSchema: {
      limit: z.number().int().min(1).max(100).optional().default(20),
    },
  },
  async ({ limit }) => ({
    content: [
      {
        type: "text",
        text: JSON.stringify(await admin.suppression.list(limit), null, 2),
      },
    ],
  }),
);

server.registerTool(
  "remove_suppression",
  {
    description: "Remove suppression record and clear suppressed flag on profile",
    inputSchema: { email: z.string().email() },
  },
  async ({ email }) => ({
    content: [
      {
        type: "text",
        text: JSON.stringify(await admin.suppression.remove(email), null, 2),
      },
    ],
  }),
);

// ── Engagement ─────────────────────────────────────────────────────────────

server.registerTool(
  "get_subscriber_events",
  {
    description: "Get engagement events for one subscriber",
    inputSchema: {
      email: z.string().email(),
      eventType: z.enum(["delivery", "open", "click", "bounce", "complaint", "reply"]).optional(),
      startDate: z.string().optional().describe("ISO 8601 date"),
      endDate: z.string().optional().describe("ISO 8601 date"),
      limit: z.number().int().min(1).max(100).optional().default(20),
    },
  },
  async ({ email, eventType, startDate, endDate, limit }) => ({
    content: [
      {
        type: "text",
        text: JSON.stringify(
          await admin.engagement.getSubscriberEvents(email, {
            eventType,
            startDate,
            endDate,
            limit,
          }),
          null,
          2,
        ),
      },
    ],
  }),
);

server.registerTool(
  "get_template_events",
  {
    description: "Get engagement events across all subscribers for a template",
    inputSchema: {
      templateKey: z.string(),
      eventType: z.enum(["delivery", "open", "click", "bounce", "complaint", "reply"]).optional(),
      startDate: z.string().optional().describe("ISO 8601 date"),
      endDate: z.string().optional().describe("ISO 8601 date"),
      limit: z.number().int().min(1).max(100).optional().default(20),
    },
  },
  async ({ templateKey, eventType, startDate, endDate, limit }) => ({
    content: [
      {
        type: "text",
        text: JSON.stringify(
          await admin.engagement.getTemplateEvents(templateKey, {
            eventType,
            startDate,
            endDate,
            limit,
          }),
          null,
          2,
        ),
      },
    ],
  }),
);

server.registerTool(
  "get_sequence_events",
  {
    description: "Get engagement events for all templates in a sequence",
    inputSchema: {
      sequenceId: z.string(),
      eventType: z.enum(["delivery", "open", "click", "bounce", "complaint", "reply"]).optional(),
      startDate: z.string().optional().describe("ISO 8601 date"),
      endDate: z.string().optional().describe("ISO 8601 date"),
      limit: z.number().int().min(1).max(100).optional().default(20),
    },
  },
  async ({ sequenceId, eventType, startDate, endDate, limit }) => ({
    content: [
      {
        type: "text",
        text: JSON.stringify(
          await admin.engagement.getSequenceEvents(sequenceId, {
            eventType,
            startDate,
            endDate,
            limit,
          }),
          null,
          2,
        ),
      },
    ],
  }),
);

// ── Templates ──────────────────────────────────────────────────────────────

server.registerTool(
  "list_templates",
  {
    description: "List template keys in S3",
    inputSchema: {
      prefix: z.string().optional(),
    },
  },
  async ({ prefix }) => ({
    content: [
      {
        type: "text",
        text: JSON.stringify(await admin.templates.list(prefix), null, 2),
      },
    ],
  }),
);

server.registerTool(
  "preview_template",
  {
    description: "Render a template with a subscriber's data",
    inputSchema: {
      templateKey: z.string(),
      email: z.string().email(),
    },
  },
  async ({ templateKey, email }) => ({
    content: [
      {
        type: "text",
        text: JSON.stringify(
          await admin.templates.previewWithSubscriber(templateKey, email),
          null,
          2,
        ),
      },
    ],
  }),
);

server.registerTool(
  "validate_template",
  {
    description: "Check Liquid syntax of a template",
    inputSchema: { templateKey: z.string() },
  },
  async ({ templateKey }) => ({
    content: [
      {
        type: "text",
        text: JSON.stringify(await admin.templates.validate(templateKey), null, 2),
      },
    ],
  }),
);

// ── Sequences ─────────────────────────────────────────────────────────────

server.registerTool(
  "list_sequences",
  {
    description:
      "List deployed sequences by discovering S3 template prefixes and Step Functions state machines",
    inputSchema: {},
  },
  async () => ({
    content: [
      {
        type: "text",
        text: JSON.stringify(await admin.sequences.list(), null, 2),
      },
    ],
  }),
);

server.registerTool(
  "export_sequence",
  {
    description:
      "Export a deployed sequence - reverse-parses ASL to SequenceDefinition, fetches templates and EventBridge trigger config",
    inputSchema: {
      sequenceId: z.string().describe("The sequence ID to export (kebab-case)"),
    },
  },
  async ({ sequenceId }) => ({
    content: [
      {
        type: "text",
        text: JSON.stringify(await admin.sequences.export(sequenceId), null, 2),
      },
    ],
  }),
);

server.registerTool(
  "list_sequence_subscribers",
  {
    description:
      "List subscribers currently running in a sequence (active executions, newest first)",
    inputSchema: {
      sequenceId: z.string().describe("The sequence ID (kebab-case)"),
      limit: z.number().int().min(1).max(100).optional().default(50),
    },
  },
  async ({ sequenceId, limit }) => ({
    content: [
      {
        type: "text",
        text: JSON.stringify(await admin.sequences.listSubscribers(sequenceId, limit), null, 2),
      },
    ],
  }),
);

// ── Broadcasts ───────────────────────────────────────────────────────────

server.registerTool(
  "send_broadcast",
  {
    description:
      "Send a one-off broadcast email to filtered subscribers. Invokes BroadcastFn directly to resolve subscribers and fan out via SQS. Use dryRun to preview audience size without sending.",
    inputSchema: {
      broadcastId: z.string().describe("Unique broadcast identifier (kebab-case)"),
      templateKey: z.string().describe("S3 template key (e.g., broadcasts/product-update)"),
      subject: z.string().describe("Email subject line (supports Liquid variables)"),
      senderFromEmail: z.string().email().describe("SES-verified sender email"),
      senderFromName: z.string().describe("Sender display name"),
      senderReplyToEmail: z.string().email().optional().describe("Reply-To address"),
      listUnsubscribe: z
        .boolean()
        .optional()
        .default(true)
        .describe("Include List-Unsubscribe headers"),
      filterTags: z
        .array(z.string())
        .optional()
        .describe("Tags filter (AND logic - subscriber must have ALL)"),
      filterAttributes: z
        .record(z.unknown())
        .optional()
        .describe("Attribute equality filters on subscriber profiles"),
      dryRun: z
        .boolean()
        .optional()
        .default(false)
        .describe("When true, resolves subscribers and returns count without sending"),
    },
  },
  async ({ dryRun, ...params }) => ({
    content: [
      {
        type: "text",
        text: JSON.stringify(
          await admin.broadcasts.send({
            ...buildBroadcastPayload(params),
            ...(dryRun ? { dryRun: true } : {}),
          }),
          null,
          2,
        ),
      },
    ],
  }),
);

server.registerTool(
  "schedule_broadcast",
  {
    description:
      "Schedule a one-off broadcast email for a future UTC timestamp via AWS EventBridge Scheduler. Runs a dry-run first to capture expected audience size.",
    inputSchema: {
      broadcastId: z.string().describe("Unique broadcast identifier (kebab-case)"),
      templateKey: z.string().describe("S3 template key (e.g., broadcasts/product-update)"),
      subject: z.string().describe("Email subject line (supports Liquid variables)"),
      scheduledAt: z.string().describe("ISO 8601 UTC timestamp when the broadcast should be sent"),
      senderFromEmail: z.string().email().describe("SES-verified sender email"),
      senderFromName: z.string().describe("Sender display name"),
      senderReplyToEmail: z.string().email().optional().describe("Reply-To address"),
      listUnsubscribe: z
        .boolean()
        .optional()
        .default(true)
        .describe("Include List-Unsubscribe headers"),
      filterTags: z
        .array(z.string())
        .optional()
        .describe("Tags filter (AND logic - subscriber must have ALL)"),
      filterAttributes: z
        .record(z.unknown())
        .optional()
        .describe("Attribute equality filters on subscriber profiles"),
    },
  },
  async ({ scheduledAt, ...params }) => ({
    content: [
      {
        type: "text",
        text: JSON.stringify(
          await admin.broadcasts.schedule({
            ...buildBroadcastPayload(params),
            scheduledAt,
          }),
          null,
          2,
        ),
      },
    ],
  }),
);

server.registerTool(
  "cancel_scheduled_broadcast",
  {
    description:
      "Cancel a scheduled broadcast by deleting its EventBridge Schedule and marking the record cancelled",
    inputSchema: {
      broadcastId: z.string().describe("The scheduled broadcast ID to cancel"),
    },
  },
  async ({ broadcastId }) => ({
    content: [
      {
        type: "text",
        text: JSON.stringify(await admin.broadcasts.cancelScheduled(broadcastId), null, 2),
      },
    ],
  }),
);

server.registerTool(
  "get_broadcast",
  {
    description:
      "Get a broadcast record by ID, showing config, filters, subscriber count, and send time",
    inputSchema: {
      broadcastId: z.string().describe("The broadcast ID to look up"),
    },
  },
  async ({ broadcastId }) => ({
    content: [
      {
        type: "text",
        text: JSON.stringify(await admin.broadcasts.get(broadcastId), null, 2),
      },
    ],
  }),
);

server.registerTool(
  "list_broadcasts",
  {
    description: "List recent broadcasts, most recent first",
    inputSchema: {
      limit: z.number().int().min(1).max(100).optional().default(20),
    },
  },
  async ({ limit }) => ({
    content: [
      {
        type: "text",
        text: JSON.stringify(await admin.broadcasts.list(limit), null, 2),
      },
    ],
  }),
);

// ── Skills ─────────────────────────────────────────────────────────────────

server.registerTool(
  "sync_skills",
  {
    description:
      "Refresh the project's .claude/skills/ directory from the canonical skills shipped with @mailshot/skills. Existing files are overwritten — local edits are recoverable via git.",
    inputSchema: {
      projectRoot: z
        .string()
        .optional()
        .describe("Project root to sync into. Defaults to the current working directory."),
    },
  },
  async ({ projectRoot }) => ({
    content: [
      {
        type: "text",
        text: JSON.stringify(syncSkills(projectRoot), null, 2),
      },
    ],
  }),
);

// ── System health ──────────────────────────────────────────────────────────

server.registerTool(
  "get_failed_executions",
  {
    description: "Get recent Step Functions execution failures",
    inputSchema: {
      stateMachineArn: z.string().describe("ARN of the state machine to check"),
      startDate: z.string().optional().describe("ISO 8601 date"),
      limit: z.number().int().min(1).max(100).optional().default(20),
    },
  },
  async ({ stateMachineArn, startDate, limit }) => ({
    content: [
      {
        type: "text",
        text: JSON.stringify(
          await admin.sequences.getFailedExecutions(stateMachineArn, { startDate, limit }),
          null,
          2,
        ),
      },
    ],
  }),
);

server.registerTool(
  "get_delivery_stats",
  {
    description: "Get aggregate event counts in a period",
    inputSchema: {
      startDate: z.string().describe("ISO 8601 date"),
      endDate: z.string().describe("ISO 8601 date"),
    },
  },
  async ({ startDate, endDate }) => ({
    content: [
      {
        type: "text",
        text: JSON.stringify(await admin.engagement.getDeliveryStats(startDate, endDate), null, 2),
      },
    ],
  }),
);

// ── Start server ───────────────────────────────────────────────────────────

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
