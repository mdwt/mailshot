<div align="center">
  <img width="920" alt="Mailshot: AI-native email marketing on AWS" src="./assets/github-banner.png" />

  <p align="center">
    <a href="LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/license-MIT-f4f4f5?style=flat-square&labelColor=e4e4e7&color=f4f4f5&logoColor=18181b" /></a>
    <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5.9-f4f4f5?style=flat-square&labelColor=e4e4e7" />
    <img alt="AWS CDK and SES" src="https://img.shields.io/badge/AWS-CDK%20%26%20SES-f4f4f5?style=flat-square&labelColor=e4e4e7" />
    <img alt="Next.js 16 Studio" src="https://img.shields.io/badge/Studio-Next.js%2016-f4f4f5?style=flat-square&labelColor=e4e4e7" />
    <a href="https://mailshot.dev"><img alt="Docs" src="https://img.shields.io/badge/docs-mailshot.dev-18181b?style=flat-square&labelColor=e4e4e7" /></a>
  </p>

  <p><strong>AI-native email marketing on AWS.</strong><br />Design emails with AI, build sequences, and send broadcasts from your coding agent or Mailshot Studio with no contact limits. <a href="https://mailshot.dev">mailshot.dev</a></p>
</div>

---

## What is Mailshot?

Mailshot is an open-source serverless email platform built on AWS. It runs multi-step sequences, one-off and scheduled broadcasts, and transactional emails inside your own AWS account. The stack uses EventBridge, EventBridge Scheduler, Step Functions, SQS, Lambda, DynamoDB, S3, and SES.

You can operate the same AWS stack in three ways.

- **Mailshot Studio (`@mailshot/studio`).** Run the Next.js 16 dashboard and AI Email Design Studio locally with `pnpm studio`, or deploy it to Vercel with `STUDIO_MODE=cloud` for team access.
- **TypeScript SDK and CDK infrastructure (`@mailshot/sdk`, `@mailshot/cdk`).** Keep sequence definitions in Git (`sequence.config.ts`), deploy with AWS CDK, publish app events with `@mailshot/sdk`, and automate operations with `@mailshot/sdk/admin`.
- **Claude Code and MCP (`@mailshot/mcp`, `@mailshot/skills`).** Use 25 MCP tools backed by `@mailshot/sdk/admin` and 8 workflow skills to create sequences, preview live templates, schedule broadcasts, and deploy from your terminal.

## Highlights

- **AI Email Design Studio.** Design templates in a chat composer (`assistant-ui`) with image and GIF attachments, voice input, and desktop and mobile previews. Preview live DynamoDB LiquidJS values, set brand theme tokens, and send SES test emails.
- **56 React Email blocks and 6 starter presets (`@mailshot/email-components`).** The catalog includes 46 custom Mailshot blocks and 10 standard React Email components across 9 categories. You can also bring your own HTML, MJML, or Maizzle templates.
- **Multi-provider AI adapters (`@mailshot/ai`).** Connect to Anthropic, AWS Bedrock, OpenAI, Google Gemini, or any OpenAI-compatible gateway (Ollama, LiteLLM, OpenRouter, Vercel AI Gateway) via `AI_PROVIDER`. Switch models at runtime without restarting.
- **Visual workflow canvas and code-first sequences.** Define `send`, `wait`, `choice`, `condition`, and `exitOn` flows in TypeScript. Inspect live graphs, active subscribers, and failed executions in Mailshot Studio.
- **Scheduled and throttled broadcasts.** Filter audiences by tags (AND logic) and profile attributes, and preview audience size with a dry run. Send immediately via SQS with `BROADCAST_MAX_CONCURRENCY`, or schedule future UTC sends with EventBridge Scheduler (`SCHEDULER_ROLE_ARN`).
- **Subscriber profiles and deliverability.** Browse a server-paginated subscriber directory and inspect per-subscriber attributes, tags, active executions, send logs, and engagement timelines at `/subscribers/[email]`. Every send includes a plain-text fallback, HMAC one-click unsubscribe, and bounce and complaint suppression.

## Quickstart

```bash
npx create-mailshot my-app
cd my-app
cp .env.example .env      # Add your AWS stack settings and optional AI provider key
pnpm studio               # Launch Mailshot Studio on http://localhost:3333
```

To work from the terminal with Claude Code, run `claude` inside `my-app` and use `/setup-env`, `/create-sequence`, and `/deploy`. You can also deploy manually with `pnpm build && pnpm synth && pnpm cdk:deploy`.

Read the full walkthrough in the [Mailshot quickstart guide](https://mailshot.dev/docs/quickstart).

## Cost model

Mailshot runs on pay-per-use AWS serverless services with no idle servers and no per-contact SaaS tiers. Amazon SES charges $0.10 per 1,000 emails. Step Functions, Lambda, DynamoDB, SQS, EventBridge Scheduler, and S3 cost pennies at low to medium volume.

| Subscribers | Estimated AWS cost | Typical email SaaS     |
| ----------- | ------------------ | ---------------------- |
| 1,000       | ~$5 per month      | $30 to $40 per month   |
| 5,000       | ~$8 per month      | $75 to $100 per month  |
| 10,000      | ~$12 per month     | $110 to $140 per month |
| 25,000      | ~$20 per month     | $200 to $270 per month |

## Architecture

```
Your App (@mailshot/sdk)              Mailshot Studio and @mailshot/mcp
  │  publishes events                   │  control plane (@mailshot/sdk/admin)
  ▼                                     ▼
EventBridge ──→ Step Functions ──→ SendEmailFn ──→ SES (HTML + plain-text fallback)
  │                                  │    ▲
  └─ BroadcastFn ──→ SQS Queue ──────┘    │
     ▲               (maxConcurrency)     S3 (.html + optional .txt)
     │                                    DynamoDB (state + engagement events)
EventBridge Scheduler
(scheduled broadcasts)
```

| Service                   | Role                                                                                                                                                                                        |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **EventBridge**           | Receives application events on a custom bus and routes them to Step Functions, `SendEmailFn`, `SubscribeFn`, and `SequenceExitFn`                                                           |
| **EventBridge Scheduler** | Triggers one-time scheduled broadcasts at a future UTC timestamp using `BroadcastSchedulerRole`                                                                                             |
| **Step Functions**        | Orchestrates multi-step sequences with `send`, `wait`, `choice`, and `condition` steps                                                                                                      |
| **SQS**                   | Buffers broadcast fan-out with a dead-letter queue and a configurable `BROADCAST_MAX_CONCURRENCY` guard (default `10`)                                                                      |
| **Lambda**                | Runs 9 core functions (`SendEmail`, `CheckCondition`, `Unsubscribe`, `BounceHandler`, `EngagementHandler`, `SequenceExit`, `Subscribe`, `Broadcast`, `Tags`) and conditional `ReplyHandler` |
| **DynamoDB**              | Stores subscriber state (profiles, tags, executions, send logs, broadcasts, stats, config) in one on-demand table and engagement events in a second table                                   |
| **S3**                    | Stores rendered `.html` and optional `.txt` templates with 10-minute in-memory Lambda caching                                                                                               |
| **SES and SNS**           | Sends multipart HTML and plain-text emails, tracks opens, clicks, bounces, and complaints, and captures opt-in inbound replies                                                              |

## Sequences as code

Sequences live in TypeScript files under `sequences/<id>/sequence.config.ts`. CDK discovers them automatically and builds Step Functions state machines.

```typescript
import type { SequenceDefinition } from "@mailshot/shared";

export default {
  id: "trial-expiring",
  sender: {
    fromEmail: "hello@example.com",
    fromName: "Acme",
  },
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

- Set `transactional: true` on a sequence so onboarding or receipt emails still reach marketing-unsubscribed subscribers. Bounce and complaint suppression always applies.
- Templates use [LiquidJS](https://liquidjs.com/) (`{{ firstName }}`, `{{ email }}`, `{{ currentYear }}`, `{{ unsubscribeUrl }}`, conditionals, and loops) in both body and subject lines. Every email includes a plain-text fallback.

## AI provider configuration (`@mailshot/ai`)

Configure the AI Email Design Studio in `.env`, or switch providers and models live inside Mailshot Studio.

| `AI_PROVIDER`       | Default model                                  | Required environment variables                  |
| ------------------- | ---------------------------------------------- | ----------------------------------------------- |
| `anthropic`         | `claude-sonnet-4-5`                            | `ANTHROPIC_API_KEY`                             |
| `bedrock`           | `us.anthropic.claude-sonnet-4-5-20250929-v1:0` | `AWS_REGION`, `AWS_BEDROCK_REGION`, or `REGION` |
| `openai`            | `gpt-4.1`                                      | `OPENAI_API_KEY`                                |
| `google`            | `gemini-2.5-flash`                             | `GOOGLE_GENERATIVE_AI_API_KEY`                  |
| `openai-compatible` | `anthropic/claude-sonnet-4-5`                  | `AI_BASE_URL` (optional `AI_API_KEY`)           |

## Packages and apps

| Package or app               | Description                                                                                                                                                        |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `@mailshot/shared`           | Shared TypeScript types, DynamoDB key builders, config helpers, and HTML-to-plain-text utility                                                                     |
| `@mailshot/handlers`         | AWS Lambda runtime handlers (send, condition, unsubscribe, bounce, engagement, exit, subscribe, broadcast, tags, reply)                                            |
| `@mailshot/cdk`              | AWS CDK stack and constructs (DynamoDB, S3, SES, SNS, SQS, EventBridge, Scheduler role, Step Functions)                                                            |
| `@mailshot/sdk`              | TypeScript SDK with a runtime client (`@mailshot/sdk`), webhook plugin helper (`./plugin`), and admin control plane (`./admin`)                                    |
| `@mailshot/email-components` | 56 React Email blocks (46 custom and 10 standard components) across 9 categories, 6 starter presets, and LiquidJS-safe HTML and plain-text rendering               |
| `@mailshot/ai`               | Ports and adapters AI layer for Anthropic, AWS Bedrock, OpenAI, Google Gemini, and OpenAI-compatible providers                                                     |
| `@mailshot/mcp`              | 25-tool MCP server wrapping `@mailshot/sdk/admin` for subscribers, engagement, templates, sequences, and scheduled broadcasts                                      |
| `@mailshot/skills`           | 8 Claude Code workflow skills (`setup-env`, `create-sequence`, `validate-sequence`, `deploy`, `inspect-sequence`, `send-broadcast`, `import-sequence`, `teardown`) |
| `create-mailshot`            | Project generator (`npx create-mailshot my-app`)                                                                                                                   |
| `@mailshot/studio`           | Next.js 16 dashboard (`apps/studio`) with AI Email Design Studio, workflow canvas, and operations UI                                                               |
| `apps/docs`                  | Documentation site ([mailshot.dev](https://mailshot.dev))                                                                                                          |

## Resource tagging and cost tracking

`@mailshot/cdk` tags every AWS resource with `application=mailshot` and `stack=<STACK_NAME>`. Open **Cost Allocation Tags** in AWS Billing and activate both tags to track per-stack spend in AWS Cost Explorer.

## Requirements

- AWS account with SES configured
- Node.js 22 or newer
- pnpm
- Optional: AI provider key or AWS Bedrock access for the AI Email Design Studio
- Optional: Claude Code for MCP and skill-driven terminal workflows

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request.

## License

MIT
