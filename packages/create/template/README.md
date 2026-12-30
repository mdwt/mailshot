# {{PROJECT_NAME}}

Serverless email sequences on AWS, powered by [Mailshot](https://github.com/mdwt/mailshot).

## Setup

Open Claude Code in this project and run a workflow skill:

- `/setup-env` configures `.env` with your AWS resources.
- `/create-sequence` generates a sequence config and email templates.
- `/deploy` validates, builds, and deploys your stack to AWS.
- `/teardown` tears down the deployed stack and optionally removes retained data.

To run setup and deployment manually instead:

```bash
cp .env.example .env              # Fill in your AWS details
pnpm build                        # Build all sequences
pnpm synth                        # Synthesize CloudFormation from .env
pnpm cdk:deploy                   # Deploy the stack to AWS
```

## Create sequences

Each sequence lives under `sequences/<name>/`, and CDK discovers it automatically. Every sequence contains three pieces:

- **`sequence.config.ts`.** Defines the required `sender`, trigger event, `timeoutMinutes`, email steps, delays, and branches.
- **`src/emails/`.** Holds your email templates (HTML with LiquidJS variables).
- **`src/render.ts`.** Renders templates to static `.html` files in `build/<name>/templates/`.

```typescript
import type { SequenceDefinition } from "@mailshot/shared";

export default {
  id: "welcome",
  sender: {
    fromEmail: "hello@example.com",
    fromName: "Acme",
  },
  trigger: {
    detailType: "user.signed_up",
    subscriberMapping: {
      email: "$.detail.email",
      firstName: "$.detail.firstName",
      attributes: "$.detail",
    },
  },
  timeoutMinutes: 43200,
  steps: [
    { type: "send", templateKey: "welcome/day-0", subject: "Welcome, {{ firstName }}" },
    { type: "wait", days: 2 },
    { type: "send", templateKey: "welcome/day-2", subject: "Quick tip to get started" },
  ],
} satisfies SequenceDefinition;
```

Set `transactional: true` on a sequence when onboarding or receipt emails must reach marketing-unsubscribed subscribers. Bounce and complaint suppression always applies.

## Templates

Mailshot sends `.html` files rendered with [LiquidJS](https://liquidjs.com/) at send time and generates a plain-text fallback automatically. Build templates with React Email, `@mailshot/email-components`, MJML, raw HTML, or Mailshot Studio.

```html
<h1>Hey {{ firstName }},</h1>
<p>Welcome aboard. You signed up with {{ email }}.</p>
<p>&copy; {{ currentYear }} Acme</p>
<a href="{{ unsubscribeUrl }}">Unsubscribe</a>
```

Built-in Liquid variables available in every template:

- `{{ firstName }}` renders the subscriber's first name.
- `{{ email }}` renders the subscriber's normalized email address.
- `{{ currentYear }}` renders the current four-digit year.
- `{{ unsubscribeUrl }}` renders the signed one-click unsubscribe link.

Every subscriber attribute from your triggering event is also available as a Liquid variable. LiquidJS supports conditionals, loops, and filters.

## Mailshot Studio

Launch the local web dashboard and AI Email Design Studio against your AWS stack:

```bash
pnpm studio
```

Mailshot Studio reads `.env` and your local AWS credentials. It manages subscribers, tags, sequences, immediate and scheduled broadcasts, engagement analytics, and AI email design powered by `@mailshot/email-components`.

You can also deploy `@mailshot/studio` to Vercel or another Next.js host for shared team access. Set your AWS credentials, stack variables, and AI provider keys in the hosting environment.

## SDK (`@mailshot/sdk`)

Use `@mailshot/sdk` in your backend to emit events, register subscribers, update tags, and send broadcasts. Use `@mailshot/sdk/plugin` for webhook handlers and `@mailshot/sdk/admin` for control-plane queries.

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

| Command                    | Purpose                                             |
| -------------------------- | --------------------------------------------------- |
| `pnpm build`               | Build all sequences and render HTML templates       |
| `pnpm studio`              | Launch Mailshot Studio dashboard and AI designer    |
| `pnpm synth`               | Synthesize the CloudFormation template using `.env` |
| `pnpm cdk:deploy`          | Deploy the CDK stack to AWS using `.env`            |
| `pnpm --filter <name> dev` | Start the React Email dev server for one sequence   |

## MCP tools

After you run `/setup-env` or register `@mailshot/mcp`, Claude Code can call 25 MCP tools for subscribers, engagement analytics, templates, sequences, broadcasts, and system health. Try prompts such as:

- "List subscribers who signed up this week"
- "What are the open rates for the welcome sequence?"
- "Preview the day-3 email for user@example.com"
- "Are there any failed executions?"

## AWS resources

The CDK stack deploys all resources into your AWS account:

- **DynamoDB.** Stores subscriber profiles, executions, send logs, broadcasts, counters, and engagement events.
- **Lambda.** Runs handlers for sending email, checking conditions, handling bounces and unsubscribes, tracking engagement, managing tags, and running broadcasts.
- **Step Functions.** Orchestrates multi-step email sequences.
- **EventBridge.** Receives application events and routes them to sequences and handlers.
- **S3.** Stores rendered HTML and optional plain-text templates.
- **SES.** Sends emails and tracks opens, clicks, bounces, and complaints.

## Links

- [Mailshot documentation](https://mailshot.dev/docs)
- [LiquidJS reference](https://liquidjs.com/)
- [React Email components](https://react.email/docs/components/html)
