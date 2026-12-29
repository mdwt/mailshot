# {{PROJECT_NAME}}

Serverless email sequences on AWS, powered by [mailshot](https://github.com/mdwt/mailshot).

## Setup

Open Claude Code and describe what you need:

```
"Set up my environment"           → configures .env with your AWS resources
"Create a welcome sequence"       → generates sequence config + templates
"Deploy"                          → validates, builds, deploys to AWS
```

Or run the setup manually:

```bash
cp .env.example .env              # Fill in your AWS details
pnpm build                        # Build all sequences
npx cdk deploy                    # Deploy to AWS
```

## Creating sequences

Each sequence lives in `sequences/<name>/` and is auto-discovered by CDK. A sequence has:

- **`sequence.config.ts`** - defines the trigger event, email steps, delays, and branching logic
- **`src/emails/`** - email templates (HTML with Liquid variables for personalization)
- **`src/render.ts`** - renders templates to static HTML for deployment

Ask Claude Code to create one - just describe your sequence and it generates everything.

- **Transactional sequences** — mark a sequence `transactional: true` so onboarding/receipts reach subscribers who opted out of marketing (bounce/complaint suppression still applies).

## Templates

Templates are HTML files. Use any tool to produce them - React Email, `@mailshot/email-components`, MJML, raw HTML, or the visual AI Email Designer inside Mailshot Studio. At send time, mailshot renders [LiquidJS](https://liquidjs.com/) variables (and auto-generates a clean plain-text fallback when sending):

```html
<h1>Hey {{ firstName }},</h1>
<p>Welcome aboard.</p>
<a href="{{ unsubscribeUrl }}">Unsubscribe</a>
```

Any subscriber attribute from your triggering event is available as a Liquid variable. Full Liquid syntax is supported: conditionals, loops, filters.

## Mailshot Studio

Launch the local web dashboard and AI email designer against your deployed AWS stack:

```bash
pnpm studio
```

Mailshot Studio reads `.env` and your local AWS credentials to manage subscribers, tags, sequences, broadcasts (including scheduled sends), engagement analytics, and AI-assisted email design powered by `@mailshot/email-components`.

You can also deploy `@mailshot/studio` to **Vercel** (or any Next.js host) for a hosted team dashboard by configuring your AWS credentials, stack environment variables, and AI provider keys in the project settings.

## SDK (`@mailshot/sdk`)

Use `@mailshot/sdk` from your application backend to emit events, register subscribers, mutate tags, and trigger broadcasts, or use `@mailshot/sdk/plugin` for webhook handlers and `@mailshot/sdk/admin` for full control-plane queries:

```typescript
import { Mailshot } from "@mailshot/sdk";

const mailshot = new Mailshot({
  eventBusName: process.env.EVENT_BUS_NAME!,
  tagsFnName: `${process.env.STACK_NAME}-tags`,
  broadcastFnName: `${process.env.STACK_NAME}-broadcast`,
});

await mailshot.subscribe({ email: "user@example.com", firstName: "Ada" });
await mailshot.emit("trial.expiring", { email: "user@example.com", plan: "pro" });
```

## Project structure

```
sequences/          Email sequences (auto-discovered)
  <name>/
    sequence.config.ts
    src/emails/     Templates
    src/render.ts   Template renderer
bin/app.ts          CDK entry point
.env                AWS configuration
build/              Generated artifacts (gitignored)
```

## Commands

| Command                    | What it does                                     |
| -------------------------- | ------------------------------------------------ |
| `pnpm build`               | Build all sequences (compile + render templates) |
| `pnpm studio`              | Launch Mailshot Studio dashboard & AI designer   |
| `npx cdk synth`            | Synthesize CloudFormation template               |
| `npx cdk deploy`           | Deploy everything to AWS                         |
| `pnpm --filter <name> dev` | React Email dev server for a sequence            |

## MCP tools

If you ran `/setup-env` (or manually added the MCP server), Claude Code has access to subscriber management, engagement analytics, template preview, and system health tools. Ask things like:

- "List subscribers who signed up this week"
- "What are the open rates for the welcome sequence?"
- "Preview the day-3 email for user@example.com"
- "Are there any failed executions?"

## AWS resources

Everything runs on your AWS account. The CDK stack creates:

- **DynamoDB** - subscriber profiles, execution tracking, engagement events
- **Lambda** - send email, check conditions, handle bounces/unsubscribes, track engagement
- **Step Functions** - orchestrates multi-step sequences
- **EventBridge** - receives events from your app, routes to sequences
- **S3** - stores rendered HTML templates
- **SES** - sends emails, tracks opens/clicks

## Links

- [mailshot documentation](https://github.com/mdwt/mailshot)
- [LiquidJS reference](https://liquidjs.com/)
- [React Email components](https://react.email/docs/components/html) (optional)
