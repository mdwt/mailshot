<div align="center">
  <img width="920" alt="Mailshot — AI-native email marketing on AWS" src="./assets/github-banner.png" />

  <p align="center">
    <a href="LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/license-MIT-f4f4f5?style=flat-square&labelColor=e4e4e7&color=f4f4f5&logoColor=18181b" /></a>
    <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5.9-f4f4f5?style=flat-square&labelColor=e4e4e7" />
    <img alt="AWS CDK & SES" src="https://img.shields.io/badge/AWS-CDK%20%26%20SES-f4f4f5?style=flat-square&labelColor=e4e4e7" />
    <img alt="Next.js 16 Studio" src="https://img.shields.io/badge/Studio-Next.js%2016-f4f4f5?style=flat-square&labelColor=e4e4e7" />
    <a href="https://mailshot.dev"><img alt="Docs" src="https://img.shields.io/badge/docs-mailshot.dev-18181b?style=flat-square&labelColor=e4e4e7" /></a>
  </p>

  <p><strong>AI-native email marketing on AWS.</strong><br />Design emails with AI, build sequences, and send broadcasts from your coding agent or Mailshot Studio — near-free to run with no contact limits. <a href="https://mailshot.dev">mailshot.dev</a></p>
</div>

---

## What is Mailshot?

Mailshot is an open-source serverless email platform built on AWS. It runs automated multi-step sequences, one-off and scheduled broadcasts, and transactional emails directly inside your own AWS account using EventBridge, EventBridge Scheduler, Step Functions, SQS, Lambda, DynamoDB, S3, and SES.

Operate the same AWS stack in whichever way fits your workflow:

- **Mailshot Studio (`@mailshot/studio`)** — Next.js 16 visual dashboard & AI Email Design Studio. Run locally (`pnpm studio`) against your repo or deploy to Vercel (`STUDIO_MODE=cloud`) for shared team access.
- **TypeScript SDK & code-first infra (`@mailshot/sdk`, `@mailshot/cdk`)** — Version sequence definitions in Git (`sequence.config.ts`), deploy with AWS CDK, publish app events with `@mailshot/sdk`, and automate operations with `@mailshot/sdk/admin`.
- **Claude Code & MCP (`@mailshot/mcp`, `@mailshot/skills`)** — 25 MCP tools backed by `@mailshot/sdk/admin` plus 8 workflow skills for generating sequences, previewing live templates, scheduling broadcasts, and deploying from your terminal.

## Highlights

- **AI Email Design Studio** — Conversational template designer (`assistant-ui`) with drag-and-drop/paste image & GIF attachments, voice input, live desktop/mobile preview, live DynamoDB subscriber LiquidJS preview, brand theme tokens, and SES test sends.
- **56 React Email blocks & 6 starter presets (`@mailshot/email-components`)** — 46 custom Mailshot blocks across 8 categories (Headers, Heroes, Editorial, Media/Galleries/Bento, Newsletters, Conversion/Transactional, Footers, Layout) + 10 standard React Email primitives, plus full bring-your-own HTML, MJML, or Maizzle support.
- **Ports & Adapters multi-provider AI (`@mailshot/ai`)** — Use **Anthropic**, **AWS Bedrock**, **OpenAI**, **Google Gemini**, or any **OpenAI-compatible** endpoint (Ollama, LiteLLM, OpenRouter, Vercel AI Gateway) via `AI_PROVIDER` and switch models at runtime.
- **Visual workflow canvas & code-first sequences** — Define `send`, `wait`, `choice`, `condition`, and `exitOn` flows in TypeScript and inspect live graphs, active subscribers, and failed executions in Studio.
- **Scheduled & throttled broadcasts** — Filter audiences by tags (AND logic) and profile attributes, dry-run audience counts, send immediately via SQS with a concurrency guard (`BROADCAST_MAX_CONCURRENCY`), or schedule future UTC sends via AWS EventBridge Scheduler (`SCHEDULER_ROLE_ARN`).
- **Subscriber profiles & deliverability** — Server-paginated subscriber directory, dedicated `/subscribers/[email]` profiles (attributes, tags, active executions, send log, engagement timeline), automatic plain-text fallback on every email, HMAC one-click unsubscribe, and bounce/complaint suppression.

## Quickstart

```bash
npx create-mailshot my-project
cd my-project
cp .env.example .env      # Add your AWS stack settings (and optional AI provider key)
pnpm studio               # Launch Mailshot Studio on http://localhost:3333
```

Prefer terminal workflows with Claude Code? Run `claude` inside `my-project` and use `/setup-env`, `/create-sequence`, and `/deploy` (or deploy directly via `pnpm build && pnpm synth && pnpm cdk:deploy`).

See the full walkthrough at [mailshot.dev/docs/quickstart](https://mailshot.dev/docs/quickstart).

## Cost model

Everything runs on pay-per-use AWS serverless primitives — no idle servers and no per-contact SaaS tiers. SES charges $0.10 per 1,000 emails; Step Functions, Lambda, DynamoDB, SQS, EventBridge Scheduler, and S3 cost pennies at low-to-medium volume.

| Subscribers | Mailshot (est. AWS) | Typical email SaaS |
| ----------- | ------------------- | ------------------ |
| 1,000       | ~$5/mo              | $30–$40/mo         |
| 5,000       | ~$8/mo              | $75–$100/mo        |
| 10,000      | ~$12/mo             | $110–$140/mo       |
| 25,000      | ~$20/mo             | $200–$270/mo       |

## Architecture

```
Your App (@mailshot/sdk)              Mailshot Studio / @mailshot/mcp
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

| Service                   | Role                                                                                                                                                                                 |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **EventBridge**           | Custom bus receiving app events; routes to Step Functions, `SendEmailFn`, `SubscribeFn`, and `SequenceExitFn`                                                                        |
| **EventBridge Scheduler** | Fires one-time scheduled broadcasts at a future UTC timestamp via `BroadcastSchedulerRole`                                                                                           |
| **Step Functions**        | Orchestrates multi-step sequences (`send`, `wait`, `choice`, `condition`)                                                                                                            |
| **SQS**                   | Buffers broadcast fan-out with a dead-letter queue and configurable concurrency guard (`BROADCAST_MAX_CONCURRENCY`, default `10`)                                                    |
| **Lambda**                | 9 core functions (`SendEmail`, `CheckCondition`, `Unsubscribe`, `BounceHandler`, `EngagementHandler`, `SequenceExit`, `Subscribe`, `Broadcast`, `Tags`) + conditional `ReplyHandler` |
| **DynamoDB**              | Two on-demand tables: subscriber state (profiles, tags, executions, send log, broadcasts, stats) and engagement events                                                               |
| **S3**                    | Stores rendered HTML (and optional `.txt`) templates with 10-minute Lambda memory caching                                                                                            |
| **SES & SNS**             | Multipart HTML + plain-text delivery, open/click/bounce/complaint tracking, and opt-in inbound reply capture                                                                         |

## Sequences as code

Sequences are plain TypeScript files under `sequences/<id>/sequence.config.ts` that CDK auto-discovers into Step Functions state machines:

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

- Mark a sequence `transactional: true` so onboarding or receipts still reach marketing-unsubscribed contacts (bounce/complaint suppression still applies).
- Templates use [LiquidJS](https://liquidjs.com/) (`{{ firstName }}`, `{{ unsubscribeUrl }}`, conditionals, loops) in both body and subject lines, and every send automatically includes a clean plain-text fallback.

## AI provider configuration (`@mailshot/ai`)

Configure the AI Email Design Studio in `.env` (or switch providers/models live in Studio):

| `AI_PROVIDER`       | Default model                                  | Required env var(s)                               |
| ------------------- | ---------------------------------------------- | ------------------------------------------------- |
| `anthropic`         | `claude-sonnet-4-5`                            | `ANTHROPIC_API_KEY`                               |
| `bedrock`           | `us.anthropic.claude-sonnet-4-5-20250929-v1:0` | `AWS_REGION` (or `AWS_BEDROCK_REGION` / `REGION`) |
| `openai`            | `gpt-4.1`                                      | `OPENAI_API_KEY`                                  |
| `google`            | `gemini-2.5-flash`                             | `GOOGLE_GENERATIVE_AI_API_KEY`                    |
| `openai-compatible` | `anthropic/claude-sonnet-4-5`                  | `AI_BASE_URL` (optional `AI_API_KEY`)             |

## Packages & apps

| Package / App                | Description                                                                                                                                                                  |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@mailshot/shared`           | Shared TypeScript types, DynamoDB key builders, config helpers, and HTML-to-plain-text utility                                                                               |
| `@mailshot/handlers`         | AWS Lambda runtime handlers (send, condition, unsubscribe, bounce, engagement, exit, subscribe, broadcast, tags, reply)                                                      |
| `@mailshot/cdk`              | AWS CDK stack & constructs (DynamoDB, S3, SES, SNS, SQS, EventBridge, Scheduler role, Step Functions)                                                                        |
| `@mailshot/sdk`              | Unified TypeScript SDK: runtime client (`@mailshot/sdk`), framework helper (`./plugin`), and admin control plane (`./admin`)                                                 |
| `@mailshot/email-components` | 56 React Email blocks (46 custom + 10 primitives), 6 starter presets, and LiquidJS-safe HTML/text rendering                                                                  |
| `@mailshot/ai`               | Ports & Adapters GenAI layer (Anthropic, AWS Bedrock, OpenAI, Google Gemini, OpenAI-compatible)                                                                              |
| `@mailshot/mcp`              | Thin 25-tool MCP server wrapping `@mailshot/sdk/admin` (subscribers, engagement, templates, sequences, scheduled broadcasts)                                                 |
| `@mailshot/skills`           | 8 canonical Claude Code workflow skills (`setup-env`, `create-sequence`, `validate-sequence`, `deploy`, `inspect-sequence`, `send-broadcast`, `import-sequence`, `teardown`) |
| `create-mailshot`            | Project scaffolder (`npx create-mailshot my-project`)                                                                                                                        |
| `@mailshot/studio`           | Mailshot Studio (`apps/studio`) — Next.js 16 dashboard, AI Email Design Studio, workflow canvas, and ops UI                                                                  |
| `apps/docs`                  | Documentation site ([mailshot.dev](https://mailshot.dev))                                                                                                                    |

## Resource tagging & cost tracking

Every AWS resource deployed by `@mailshot/cdk` is tagged with `application=mailshot` and `stack=<STACK_NAME>`. Activate both under **AWS Billing → Cost Allocation Tags** to track per-stack spend in AWS Cost Explorer.

## Requirements

- AWS account with SES configured
- Node.js 22+
- pnpm
- Optional: AI provider key (or AWS Bedrock access) for the AI Email Design Studio
- Optional: Claude Code for MCP / skill-driven terminal workflows

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT
