# {{PROJECT_NAME}}

A [Mailshot](https://github.com/mdwt/mailshot) project for serverless email sequences on AWS, managed through Claude Code and Mailshot Studio.

## Framework documentation

For questions about sequences, templates, deployment, the DynamoDB schema, engagement tracking, or A/B testing, fetch the website documentation instead of reading framework code in `node_modules`.

- **Full documentation.** [mailshot.dev/docs](https://mailshot.dev/docs) covers every Mailshot topic.
- **LLM index.** [mailshot.dev/llms.txt](https://mailshot.dev/llms.txt) lists concise summaries and links for every doc page.

Fetch `https://mailshot.dev/llms.txt` first, then read the specific doc pages you need.

## Workflow

Manage this project through Claude Code skills. Use the matching skill for sequence creation, validation, deployment, broadcasts, and teardown instead of running raw CDK commands.

- `/setup-env` configures AWS credentials and `.env`.
- `/create-sequence` creates a new email sequence from a description.
- `/validate-sequence` checks sequence configs, templates, TypeScript types, and CDK synth.
- `/deploy` validates, builds, asks for confirmation, and deploys the stack to AWS.
- `/inspect-sequence` inspects active subscribers, engagement metrics, and recent failures for a deployed sequence.
- `/send-broadcast` sends a one-off broadcast email to filtered subscribers.
- `/import-sequence` reconstructs a deployed sequence from AWS into local code.
- `/teardown` checks active executions, destroys the CDK stack, and optionally deletes retained DynamoDB tables and S3 buckets.

`@mailshot/skills` ships these skills and refreshes `.claude/skills/` during `pnpm install` (`postinstall`). Run `pnpm sync-skills` to refresh them manually after upgrading.

### Build commands used by skills

```bash
pnpm build                    # Build all sequences (compiles TypeScript and renders templates to build/)
pnpm studio                   # Launch Mailshot Studio locally
pnpm typecheck                # Typecheck all packages
pnpm synth                    # Synthesize CloudFormation (loads .env automatically)
pnpm cdk:deploy               # Deploy to AWS with CDK (loads .env automatically)
```

Commands for a single sequence:

```bash
pnpm --filter <sequenceId> build      # Build one sequence
pnpm --filter <sequenceId> dev        # Run the React Email dev server
pnpm --filter <sequenceId> typecheck  # Typecheck one sequence
```

## Mailshot Studio and packages

- **`pnpm studio` (`@mailshot/studio`).** Launches the local Next.js dashboard and AI Email Design Studio using `.env` and local AWS credentials. You can also deploy it to Vercel or another Next.js host by configuring the stack and AI environment variables.
- **`@mailshot/email-components`.** Provides 56 React Email and `@json-render/react-email` blocks across 9 categories, brand themes, and 6 starter presets.
- **`@mailshot/sdk`.** Exports `@mailshot/sdk` (`Mailshot` client for `emit`, `subscribe`, `tags`, and `broadcast`), `@mailshot/sdk/plugin` (`definePlugin`), and `@mailshot/sdk/admin` (`MailshotAdmin`).

## Project structure

- `sequences/` holds one directory per email sequence, each with a `sequence.config.ts`.
- `bin/app.ts` is the CDK entry point. It loads `.env` and discovers sequences automatically.
- `.env` stores AWS configuration (account, region, SES, and resource names). Run `/setup-env` to generate it.
- `build/` stores generated HTML templates and CDK outputs (gitignored).
- `tsconfig.base.json` defines the shared TypeScript config extended by every sequence.

## How sequences work

Each sequence lives under `sequences/<sequenceId>/` and contains four files or directories:

- `sequence.config.ts` exports a typed `SequenceDefinition` (sender identity, trigger event, `timeoutMinutes`, steps, delays, and branches).
- `src/emails/*.tsx` (or any HTML source) holds your email templates.
- `src/render.ts` writes rendered templates to `build/<sequenceId>/templates/*.html`.
- `package.json` registers the sequence as a workspace package.

CDK discovers every `sequences/*/sequence.config.ts` file automatically without manual registration.

## Templates

Mailshot sends static `.html` files and renders [LiquidJS](https://liquidjs.com/) variables at send time. You can author templates with React Email, `@mailshot/email-components`, MJML, or plain HTML. Your render script only needs to write `.html` files to `build/<sequenceId>/templates/`.

Built-in Liquid variables available in every template:

- `{{ firstName }}` is the subscriber's first name.
- `{{ email }}` is the subscriber's normalized email address.
- `{{ currentYear }}` is the current four-digit year.
- `{{ unsubscribeUrl }}` is the HMAC-signed one-click unsubscribe link (never expires).
- Any custom attribute mapped via `subscriberMapping.attributes` on the trigger event.

## Sequence config types

Every `SequenceDefinition` requires `id`, `sender`, `trigger`, `timeoutMinutes`, and `steps`. There are no project-level sender defaults.

Define `sender` on each sequence with these fields:

- `fromEmail` (required) is the SES-verified sending address.
- `fromName` (required) is the display name in the `From` header.
- `replyToEmail` (optional) sets the `Reply-To` header.
- `captureReplies` (optional) creates an SES receipt rule to capture inbound replies.
- `forwardRepliesTo` (optional) forwards captured replies to another inbox.
- `listUnsubscribe` (optional, default `true`) controls `List-Unsubscribe` headers. Set it to `false` for cold outreach.

Set `transactional: true` on `SequenceDefinition` (not on `sender`) only for transactional flows such as purchase onboarding, receipts, or account notices. Transactional sequences bypass marketing unsubscribes and omit `List-Unsubscribe` headers. Bounce and complaint suppression always applies.

```typescript
import type { SequenceDefinition } from "@mailshot/shared";

export default {
  id: "onboarding",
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
    { type: "send", templateKey: "onboarding/welcome", subject: "Welcome, {{ firstName }}" },
    { type: "wait", days: 3 },
    { type: "send", templateKey: "onboarding/tips", subject: "Getting the most out of Acme" },
  ],
} satisfies SequenceDefinition;
```

Supported step types are `send`, `wait`, `choice` (branches on event data), and `condition` (branches on DynamoDB lookups). For A/B testing, pass `variants` (`Array<{ templateKey, subject }>`) on a `send` step instead of a single `templateKey` and `subject`. Variant selection is deterministic per subscriber and sequence.

Optional `events` entries send fire-and-forget emails when matching EventBridge events arrive. Check `@mailshot/shared` for the full `SequenceDefinition` type.

## Rename a sequence

The `id` field in `sequence.config.ts` is the single source of truth. Both `src/render.ts` and `templateKey` values derive from `id`, while the folder name is independent.

To rename a sequence when its ID conflicts with an existing AWS resource:

1. Change the `id` value in `sequence.config.ts`.
2. Change `name` in the sequence's `package.json` to match `<newId>`.
3. Rename the sequence directory to match if you want folder names aligned.
4. Run `rm -rf build/<oldId> && pnpm build` to clean and rebuild.
5. Run `pnpm synth` to verify CloudFormation synthesis.

Keep individual template `.tsx` filenames unchanged. Only the sequence ID changes.

## Key conventions

- Sequence packages compile to CommonJS with `Node16` module resolution.
- TypeScript uses strict mode, target `ES2022`, and Node.js 22 runtime.
- Sequence packages use `<sequenceId>` as their package name (no scope) and `workspace:*` for shared dependencies.
- `bin/app.ts` reads all configuration from `.env` with no hardcoded stack values.
- `pnpm synth` and `pnpm cdk:deploy` load `.env` automatically through `dotenv-cli`. Never run raw `npx cdk` commands directly.
- Never run `pnpm deploy`. pnpm intercepts `deploy` as a built-in command and fails. Use `pnpm cdk:deploy` for raw CDK deploys, or run `/deploy` to validate, build, and confirm first.
- When the user asks to deploy, always run `/deploy` instead of running `pnpm cdk:deploy` directly.
