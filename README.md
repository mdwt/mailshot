<div align="center"><img width="800"  alt="mailshot banner" src="https://github.com/user-attachments/assets/cc20b75f-68b0-49d7-a3e5-43f187e9244b" />

  <p align="center">
    <img src="https://img.shields.io/badge/AWS-Step%20Functions-FF9900?logo=amazonaws&logoColor=white&style=for-the-badge" />
    <img src="https://img.shields.io/badge/AWS-SES-FF9900?logo=amazonaws&logoColor=white&style=for-the-badge" />
    <img src="https://img.shields.io/badge/Database-DynamoDB-4053D6?logo=amazon-dynamodb&logoColor=white&style=for-the-badge" />
    <img src="https://img.shields.io/badge/Claude-MCP-D97757?logo=anthropic&logoColor=white&style=for-the-badge" />
  </p>

<strong>Open-source serverless email sequences on AWS, managed entirely through Claude Code. [mailshot.dev](https://mailshot.dev/)</strong>

</div>

---

## What is mailshot?

mailshot is a serverless email sequencing framework built on AWS. It handles event-triggered sequences like onboarding drips
and evergreen mailers, all serverless and managed by AI.

Designing sequences, deploying infrastructure, managing subscribers, checking engagement. All of it through conversation.

You describe what you want, Claude Code generates the sequence config, the templates, validates everything, and deploys it to your AWS account.

```
You:  "Create a 3-part re-engagement sequence for users inactive for 30 days."
      Claude generates sequence config, email templates, and build files.

You:  "Preview the day-3 email for user@example.com"
      Claude renders the template with live subscriber data from DynamoDB.

You:  "What are the open rates for the welcome sequence this week?"
      Claude queries the engagement table and reports back.

You:  "Deploy"
      Claude validates, builds, and deploys to AWS.
```

## Why?

Cost, convenience and effeciency.

- Email platforms charge $30 to $300/month based on subscriber count for infrastructure that costs a few dollars to run.
- Configuring sequences on platforms means clicking through dated UIs, dragging blocks around, navigating dashboards built ten years ago.
- You're already using AI to write email copy, design templates, and plan sequences, it makes sense to have the entire workflow in one place.

Costs are low, you only pay for a few lambda executions and SES sends - i.e. $5/month at 1,000 subscribers. SES charges $0.10 per 1,000 emails. DynamoDB, Lambda, and Step Functions costs are negligible at that scale. Pay-per-use only.

| Subscribers | mailshot | Typical email platform |
| ----------- | -------- | ---------------------- |
| 1,000       | ~$5/mo   | $30 to $40/mo          |
| 5,000       | ~$8/mo   | $75 to $100/mo         |
| 10,000      | ~$12/mo  | $110 to $140/mo        |
| 25,000      | ~$20/mo  | $200 to $270/mo        |

## Architecture

```
Your App → EventBridge → Step Functions → Lambda → SES → Recipient
                                            ↓
                                    S3 (templates)
                                    DynamoDB (state)
```

| Service                   | What it does                                                                                                    |
| ------------------------- | --------------------------------------------------------------------------------------------------------------- |
| **EventBridge**           | Receives events from your app, routes them to sequences or single sends                                         |
| **EventBridge Scheduler** | Fires one-time scheduled broadcasts at a future timestamp                                                       |
| **Step Functions**        | Orchestrates multi-step sequences: sends, delays, branches, conditions                                          |
| **SQS**                   | Buffers broadcast fan-out with a configurable concurrency guard (`BROADCAST_MAX_CONCURRENCY`)                   |
| **Lambda**                | Serverless handlers: send email (with plain-text fallback), conditions, tags, broadcasts, bounces, engagement   |
| **DynamoDB**              | Two tables: subscriber state (profiles, executions, send log) and engagement events (opens, clicks, deliveries) |
| **S3**                    | Stores rendered HTML templates                                                                                  |
| **SES**                   | Sends the emails (HTML + auto-generated plain-text fallback), tracks opens and clicks                           |

## Sequences as code

Describe the sequence you want and Claude Code generates the full config - triggers, steps, delays, branches, and email templates. The output is a structured definition you can read, diff, and review.

```typescript
import type { SequenceDefinition } from "@mailshot/shared";

export default {
  id: "trial-expiring",
  trigger: {
    detailType: "trial.expiring",
    subscriberMapping: {
      email: "$.detail.email",
      firstName: "$.detail.firstName",
      attributes: "$.detail",
    },
  },
  timeoutMinutes: 43200,
  steps: [
    { type: "send", templateKey: "trial-expiring/warning", subject: "Your trial ends soon" },
    { type: "wait", days: 2 },
    { type: "send", templateKey: "trial-expiring/last-chance", subject: "Last chance" },
    { type: "wait", days: 3 },
    {
      type: "choice",
      field: "$.subscriber.attributes.plan",
      branches: [
        {
          value: "pro",
          steps: [
            {
              type: "send",
              templateKey: "trial-expiring/upgrade-thanks",
              subject: "Welcome to Pro",
            },
          ],
        },
        {
          value: "free",
          steps: [
            {
              type: "send",
              templateKey: "trial-expiring/expired",
              subject: "Your trial has ended",
            },
          ],
        },
      ],
    },
  ],
} satisfies SequenceDefinition;
```

Templates are HTML files with [LiquidJS](https://liquidjs.com/) for runtime variables. Use whatever you want to produce the HTML - React Email, MJML, Handlebars, raw HTML, a drag-and-drop builder. mailshot doesn't care.
It stores your `.html` in S3 and renders Liquid placeholders (`{{ firstName }}`, `{{ unsubscribeUrl }}`, conditionals, loops, filters) at send time.

```html
<h1>Hey {{ firstName }},</h1>
<p>Welcome aboard. Here's what to do next...</p>
<a href="{{ dashboardUrl }}">Go to dashboard</a>
<a href="{{ unsubscribeUrl }}">Unsubscribe</a>
```

The scaffolded project uses React Email (and `@mailshot/email-components`) by default, or you can design templates visually in Mailshot Studio or drop in `.html` files directly. Every email automatically includes a clean plain-text fallback generated from your HTML for better deliverability.

- **Transactional sequences** — mark a sequence `transactional: true` so onboarding/receipts reach subscribers who opted out of marketing (bounce/complaint suppression still applies).
- **Scheduled & throttled broadcasts** — send one-off broadcasts immediately or schedule them via EventBridge Scheduler (`SCHEDULER_ROLE_ARN`), with SQS concurrency limiting (`BROADCAST_MAX_CONCURRENCY`) to protect SES send quotas.

## Mailshot Studio

Mailshot includes **Mailshot Studio** (`@mailshot/studio`), a Next.js web dashboard and AI email designer that connects directly to your AWS stack:

- **Local launch**: run `pnpm studio` inside any scaffolded project (uses your `.env` and local AWS credentials)
- **Cloud deployment**: deploy `@mailshot/studio` to Vercel or any Next.js host for shared team access
- **AI Email Designer (Ports & Adapters)**: powered by `@mailshot/ai` and `@mailshot/email-components`, supporting **Anthropic**, **AWS Bedrock**, **OpenAI**, **Google Gemini**, and **OpenAI-compatible** endpoints (Ollama, LiteLLM, OpenRouter) via `AI_PROVIDER` and `AI_MODEL`

## Getting started

This repo is the framework source. To start building email sequences with mailshot:

```bash
npx create-mailshot my-project
cd my-project
claude            # Configure, create sequences, and deploy via Claude Code
pnpm studio       # Launch Mailshot Studio dashboard & AI email designer
```

That scaffolds a new project with everything wired up - CDK infrastructure, sequence auto-discovery, Mailshot Studio, `@mailshot/sdk`, `@mailshot/email-components`, and Claude Code skills for the full workflow.

## Skills

Scaffolded projects ship with eight Claude Code skills that handle the core workflow. You don't invoke these explicitly - just describe what you want and Claude uses the right one.

| Skill                 | What it does                                                                     | Example prompt                                                   |
| --------------------- | -------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| **setup-env**         | Discovers AWS resources, writes `.env`, registers the MCP server                 | "Set up my environment"                                          |
| **create-sequence**   | Generates sequence config, email templates, and render script from a description | "Create a 3-part welcome sequence triggered by customer.created" |
| **validate-sequence** | Checks config, template references, types, and CDK synthesis                     | "Validate the onboarding sequence"                               |
| **deploy**            | Validates all sequences, builds everything, deploys to AWS                       | "Deploy"                                                         |
| **inspect-sequence**  | Shows active subscribers, recent engagement, and recent failures for a sequence  | "Who's in onboarding right now?"                                 |
| **send-broadcast**    | Sends a one-off broadcast email to filtered subscribers                          | "Send our April update to everyone tagged product-updates"       |
| **import-sequence**   | Reconstructs `sequence.config.ts` and templates from a deployed sequence on AWS  | "Import the trial-expiring sequence from AWS"                    |
| **teardown**          | Validates and runs `cdk destroy` to remove the stack                             | "Tear down the dev stack"                                        |

Skills are published as the [`@mailshot/skills`](packages/skills) npm package and refresh automatically on `pnpm install` via a `postinstall` hook in scaffolded projects. Run `pnpm sync-skills` to refresh manually after upgrading. Local edits are overwritten on sync — git is the safety net.

## MCP tools

Once connected, Claude Code has access to:

**Subscribers** get, list, update, delete, unsubscribe, resubscribe

**Engagement** query opens, clicks, deliveries, bounces, complaints per subscriber, per template, or per sequence

**Templates** list, preview with live data, validate Liquid syntax

**Suppression** list suppressed addresses, remove suppressions

**System** failed executions, delivery stats

## Framework structure

This repo contains the framework packages published to npm. User projects created with `npx create-mailshot` depend on these.

```
packages/
  shared/            Types, constants, DynamoDB key helpers
  handlers/          Lambda functions + shared lib modules
  cdk/               AWS CDK infrastructure
  sdk/               Official runtime client, plugin helper, and admin control-plane SDK
  email-components/  React Email + @json-render/react-email component catalog & presets
  ai/                Ports & Adapters GenAI layer (Anthropic, Bedrock, OpenAI, Gemini, OpenAI-compatible)
  mcp/               MCP server for Claude Code
  skills/            Canonical Claude Code skills package
  create/            CLI scaffolder (npx create-mailshot)
apps/
  studio/            Mailshot Studio — Next.js dashboard & AI email designer (@mailshot/studio)
  docs/              Documentation site (mailshot.dev)
```

## Resource tagging & cost tracking

Every resource in the stack is automatically tagged with:

| Tag           | Value             | Purpose                                      |
| ------------- | ----------------- | -------------------------------------------- |
| `application` | `mailshot`        | Identifies all resources created by mailshot |
| `stack`       | Your `STACK_NAME` | Identifies which specific deployment owns it |

These tags propagate to all child resources (DynamoDB tables, S3 buckets, Lambdas, Step Functions, EventBridge bus, SNS topics, IAM roles, etc.).

**To track costs per stack in AWS Cost Explorer:**

1. Go to **AWS Billing → Cost Allocation Tags**
2. Activate the `application` and `stack` tags as cost allocation tags
3. After ~24 hours, open **Cost Explorer** → Group by → Tag → `stack`

This lets you see the full cost of each mailshot deployment. Use the `application` tag to see combined costs across all mailshot stacks, or filter by `stack` to drill into a single deployment.

## Requirements

- AWS account with SES in production mode
- Node.js 22+
- Claude Code
- pnpm

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT
