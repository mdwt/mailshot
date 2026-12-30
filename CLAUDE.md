# CLAUDE.md

This file guides Claude Code (`claude.ai/code`) when working in this repository.

## Build and development commands

```bash
pnpm -r build              # Build all packages (shared must build first)
pnpm -r test               # Run all tests (vitest)
pnpm -r typecheck          # Typecheck all packages (includes test files)
pnpm lint                  # Run ESLint across all packages (flat config from root)
pnpm lint:fix              # Run ESLint with auto-fix
pnpm format                # Format all files with Prettier
pnpm format:check          # Check formatting with Prettier (CI)

# Versioning and CI
pnpm changeset             # Create a changeset interactively (AI agents should write .changeset/<name>.md directly)
pnpm version-packages      # Apply changesets, bump versions, and update changelogs (run by release.yml)
pnpm ci:publish            # Build and publish packages (used by GitHub Actions OIDC Trusted Publishing)
pnpm release               # Run a full local release (version-packages, build, and publish)

# Single package and local operations
pnpm --filter @mailshot/handlers build
pnpm --filter @mailshot/handlers test
pnpm studio                               # Launch Mailshot Studio locally (Next.js dev server)
AWS_PROFILE=<profile> pnpm synth          # Synthesize CloudFormation
AWS_PROFILE=<profile> pnpm run deploy     # Deploy to AWS (do not run pnpm deploy, which pnpm intercepts)
```

Do not run bare `pnpm deploy`. pnpm intercepts `deploy` as a built-in workspace command and exits with `ERR_PNPM_NOTHING_TO_DEPLOY`. Always run `pnpm run deploy`.

## Architecture

Mailshot is a product-agnostic serverless email sequencing framework on AWS. The framework defines contracts for event ingestion, subscriber management, template rendering, and sequence execution. Users provide their own Step Functions sequences, HTML templates, and application events.

### Monorepo packages and apps

All workspace packages live under pnpm workspaces.

- **`packages/shared`.** Defines shared types and constants for handlers, CDK, SDK, AI, and Studio. Build this package first. It exports DynamoDB key helpers such as `subscriberPK()`, `executionSK()`, and `sentSK()`.
- **`packages/handlers`.** Contains AWS Lambda handlers and shared runtime modules. Every handler reads configuration from Lambda environment variables through `lib/config.ts`.
- **`packages/cdk`.** Defines the AWS CDK stack and constructs. Entry point `bin/app.ts` loads `.env` from the repository root and passes configuration into Lambda environment variables at deploy time.
- **`packages/sdk`.** Ships `@mailshot/sdk` with three entry points. `@mailshot/sdk` exports the `Mailshot` runtime client (`emit`, `subscribe`, `tags`, `broadcast`). `@mailshot/sdk/plugin` exports `definePlugin`. `@mailshot/sdk/admin` exports `MailshotAdmin`, the shared control plane for DynamoDB, S3, SES, Step Functions, EventBridge, and EventBridge Scheduler across Studio and MCP.
- **`packages/email-components`.** Ships the 56-block React Email and `@json-render/react-email` catalog across 9 categories, brand themes, and 6 starter presets shared by Mailshot Studio and user templates.
- **`packages/ai`.** Implements a ports and adapters AI layer (`AiProviderAdapter` and `AiAdapterRegistry`) for email generation and editing. Built-in adapters support `anthropic`, `bedrock`, `openai`, `google`, and `openai-compatible` providers via `AI_PROVIDER`, `AI_MODEL`, and provider environment variables (`ANTHROPIC_API_KEY`, `AWS_BEDROCK_REGION`, `OPENAI_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY`, `AI_BASE_URL`).
- **`packages/mcp`.** Runs the 25-tool `@mailshot/mcp` stdio server using local AWS credentials and `.env`. It covers subscribers, suppression, engagement analytics, templates, sequences (`list_sequences`, `export_sequence`, `list_sequence_subscribers`), broadcasts, system health, and `sync_skills`. Register it with `claude mcp add mailshot -e AWS_PROFILE=<profile> -- npx @mailshot/mcp`.
- **`packages/skills`.** Ships the 8 canonical Claude Code skills (`create-sequence`, `setup-env`, `validate-sequence`, `deploy`, `teardown`, `inspect-sequence`, `import-sequence`, `send-broadcast`), the `mailshot-sync-skills` binary, and `syncSkills()`. Scaffolded projects run `mailshot-sync-skills` in `postinstall`. Root `.claude/skills/` symlinks to `packages/skills/skills/` so contributors edit the exact files users receive. Syncing overwrites files unconditionally. Git protects local edits.
- **`packages/create`.** Implements the `create-mailshot` CLI (`npx create-mailshot my-app`). It embeds template files, calls `syncSkills()` at creation time, and configures `@mailshot/studio`, `@mailshot/email-components`, and `@mailshot/sdk`.
- **`apps/studio`.** Houses `@mailshot/studio`, the Next.js 16 dashboard and visual AI Email Design Studio. Run it locally with `pnpm studio` (or `mailshot-studio` in user projects) or deploy it to Vercel with `STUDIO_MODE=cloud`.
- **`apps/docs`.** Hosts the documentation site at `mailshot.dev`.

### Data flow

1. Your application publishes events to the custom EventBridge bus.
2. EventBridge rules route events to Step Functions for sequences, or directly to `SendEmailFn`, `SubscribeFn`, and `SequenceExitFn`.
3. Step Functions state machines invoke `SendEmailFn` for `register`, `send`, and `complete` actions.
4. `SendEmailFn` reads the subscriber from DynamoDB, runs pre-send checks, and fetches the template from S3. It then renders LiquidJS, sends through SES with the payload `sender`, and writes the send log.
5. SES sends bounce and complaint notifications to SNS, which invokes `BounceHandlerFn`. `BounceHandlerFn` sets `suppressed` to `true`, stops all executions (including transactional ones), and adds the address to the SES account suppression list. No sequence can bypass `suppressed`.
6. SES sends engagement events (delivery, open, click, bounce, complaint) to SNS, which invokes `EngagementHandlerFn`. `EngagementHandlerFn` writes to the Events table and atomically increments `PK = STATS#<sequenceId>`, `SK = COUNTERS` on the main table. Counter updates are best-effort and log failures without blocking event writes.
7. An unsubscribe request hits `UnsubscribeFn` via its unauthenticated Lambda Function URL. `GET` renders a confirmation form. `POST` (including RFC 8058 one-click requests) sets `unsubscribed` to `true`, stops only non-transactional executions, writes an `unsubscribe` event to the Events table, and increments sequence counters. It does not add the address to the SES suppression list or cancel transactional sequences.
8. For tags, your application invokes `TagsFn` (`${STACK_NAME}-tags`) directly via `Lambda.invoke()` with `{ email, action: "add" | "delete" | "merge", tags }`. `add` and `merge` union tags into the existing set, while `delete` subtracts them. Only the delta updates the `TAG#` inverted index, and all tag mutation logic lives in `lib/tags.ts`.
9. For broadcasts, MCP, Studio, or your application invokes `BroadcastFn` directly via `Lambda.invoke()`. `BroadcastFn` filters subscribers by tags and attributes and writes a broadcast record (`PK = BROADCAST`, `SK = <timestamp>#<broadcastId>`). `audienceSize` records resolved subscribers rather than deliveries. `BroadcastFn` fans out messages to SQS, and `SendEmailFn` consumes them with `BROADCAST_MAX_CONCURRENCY` (default `10`). Pass `dryRun: true` to count the audience without sending.
10. Scheduled broadcasts create one-time EventBridge Scheduler schedules using `BroadcastSchedulerRoleArn` (`SCHEDULER_ROLE_ARN`) to invoke `BroadcastFn` at a future UTC timestamp. You can list or cancel them before they fire. `EngagementHandlerFn` updates `STATS#<broadcastId>/COUNTERS`, which `get_broadcast` and `list_broadcasts` merge automatically.

### DynamoDB tables

**Main table (single-table design).** The main table uses no GSIs. Reverse lookups use inverted partner items.

- `PK = SUB#<email>` stores subscriber items with sort keys `PROFILE`, `EXEC#<sequenceId>`, `SENT#<timestamp>`, and `SUPPRESSION`.
- `PK = EXEC#<sequenceId>`, `SK = SUB#<email>` stores the inverted sequence execution row. `putExecution` and `deleteExecution` always wrap both `EXEC#` rows in `TransactWriteItemsCommand` so they cannot drift.
- `PK = TAG#<tag>`, `SK = SUB#<email>` stores the tag inverted index.
- `PK = BROADCAST`, `SK = <timestamp>#<broadcastId>` stores broadcast records.
- `PK = STATS#<sequenceId>`, `SK = COUNTERS` stores atomic engagement counters updated with `UpdateItem ADD`.
- `PK = CONFIG`, `SK = BRAND_THEME` stores the saved Studio brand theme.

Subscriber attributes (such as `plan`, `country`, or `platform`) live as top-level columns on the `PROFILE` item, not inside a nested `attributes` map. System columns (`PK`, `SK`, `email`, `firstName`, `unsubscribed`, `suppressed`, `tags`, `createdAt`, `updatedAt`) are fixed. Call `extractAttributes(profile)` from `dynamo-client.ts` to separate dynamic attributes from system columns.

**Events table (engagement tracking).** Items use `PK = SUB#<email>` and `SK = EVT#<timestamp>#<eventType>#<suffix>`. Two GSIs support cross-subscriber queries: `TemplateIndex` (`templateKey` + `SK`) and `SequenceIndex` (`sequenceId` + `SK`). Set `DATA_TTL_DAYS` to enable item expiration (disabled by default).

### Resource tags

`MailshotStack` tags every resource automatically through `cdk.Tags.of(this)`:

- `application: mailshot` identifies Mailshot resources across the AWS account.
- `stack: <STACK_NAME>` identifies which stack owns the resource.

Activate both as cost allocation tags in AWS Billing to track per-stack costs in Cost Explorer.

### CDK constructs (`packages/cdk/lib/constructs/`)

- **`storage`.** Creates the DynamoDB main table, Events table, S3 template bucket, and `BucketDeployment`.
- **`lambdas`.** Bundles 9 core `NodejsFunction` Lambdas (`SendEmailFn`, `CheckConditionFn`, `UnsubscribeFn`, `BounceHandlerFn`, `EngagementHandlerFn`, `SequenceExitFn`, `SubscribeFn`, `TagsFn`, `BroadcastFn`). It also creates the broadcast SQS queue, dead-letter queue, `BroadcastSchedulerRole`, and 1 conditional `ReplyHandlerFn` when any sequence sets `captureReplies: true`. esbuild bundles handlers with AWS SDK v3 externalized.
- **`ses-config`.** Creates the SES configuration set, SNS topics for bounces, complaints, and engagement events, and SES receipt rules for sequences with `captureReplies: true`.
- **`state-machines`.** Auto-discovers sequence definitions and generates Step Functions state machines.
- **`event-bus`.** Creates the custom EventBridge bus and routing rules.

### Handler lib modules (`packages/handlers/src/lib/`)

- **`config`.** Resolves runtime configuration from Lambda environment variables.
- **`dynamo-client`.** Runs DynamoDB operations for profiles, executions, send logs, suppression, and counters. Exports `extractAttributes(profile)`.
- **`template-renderer`.** Fetches templates from S3 with a 10-minute in-memory cache and renders them with LiquidJS.
- **`ses-sender`.** Calls SES v2 `SendEmail` with optional `List-Unsubscribe` headers and automatic HTML-to-plain-text fallback. Sends `X-Template-Key` and `X-Sequence-Id` headers plus SES `EmailTags` (replacing `/` with `--` because SES rejects `/` in tag values).
- **`unsubscribe-token`.** Generates and validates HMAC-SHA256 tokens using `UNSUBSCRIBE_SECRET` and `timingSafeEqual`. Tokens do not expire.
- **`display-names`.** Loads optional value-to-display-name mappings from S3.
- **`execution-stopper`.** Stops Step Functions executions for a subscriber (all executions on bounce or complaint, or only non-transactional executions on marketing unsubscribe).

### Per-sequence sender config

Every sequence defines its own `sender` object on `SequenceDefinition` inside `sequence.config.ts`. Mailshot has no project-level sender defaults.

- `fromEmail` (required). The SES-verified email address to send from.
- `fromName` (required). The display name shown in the `From` header.
- `replyToEmail` (optional). The `Reply-To` header address.
- `captureReplies` (optional). When `true`, CDK creates an SES receipt rule for `replyToEmail` that sends inbound replies through SNS to `ReplyHandlerFn`. Use this only for SES-managed inboxes.
- `forwardRepliesTo` (optional). When set with `captureReplies`, forwards captured replies via SES. The handler rewrites `From` to the verified `replyToEmail` and sets `Reply-To` to the original sender.
- `listUnsubscribe` (optional, default `true`). When `false`, omits `List-Unsubscribe` and `List-Unsubscribe-Post` headers. The `unsubscribeUrl` Liquid variable remains available for in-body links.
- `transactional` (optional, default `false`, defined on `SequenceDefinition` rather than `sender`). When `true`, all sends in the sequence (including `events` fire-and-forget emails) bypass the `unsubscribed` guard and omit `List-Unsubscribe` headers. The `suppressed` flag still blocks sends. CDK bakes this flag into Step Functions payloads at deploy time and persists it on execution rows.

CDK bakes `sender` into Step Functions payloads at deploy time. `SendEmailFn` reads `sender` from the event payload, never from environment variables.

### A/B testing

Send steps accept `variants` instead of a single `templateKey` and `subject`:

```typescript
{
  type: "send",
  variants: [
    { templateKey: "onboarding/welcome-a", subject: "Welcome aboard!" },
    { templateKey: "onboarding/welcome-b", subject: "Hey, welcome!" },
  ],
}
```

Variant assignment is deterministic. `SHA-256(email:sequenceId)` selects the same variant for a subscriber across every step in a sequence. Because each variant has its own `templateKey`, `TemplateIndex` tracks opens, clicks, and bounces per variant automatically.

## Key conventions

- All packages under `packages/` compile to CommonJS (`"type": "commonjs"`) with `Node16` module resolution, except `@mailshot/ai`, which compiles to ESM (`"type": "module"`).
- TypeScript uses strict mode, target `ES2022`, and Node.js 22 runtime.
- Imports between workspace packages use `@mailshot/<pkg>` with `.js` extensions.
- CDK uses `NodejsFunction` with esbuild bundling at deploy time and AWS SDK v3 externalized.
- Pre-send check failures (`"unsubscribed"` or `"suppressed"`) return `{ sent: false, reason }` without throwing. Sequences continue and skip the email.
- Profile upserts never overwrite `unsubscribed` or `suppressed`. Only their dedicated handlers or explicit admin actions change those flags.
- Subscriber attributes live as top-level DynamoDB columns. Event inputs still pass `attributes?: Record<string, unknown>`, which DynamoDB writes flatten while filtering out system keys.
- Set `AWS_PROFILE` in `.env` and pass it to CDK commands and the MCP server. The MCP server reads `.env` for table and bucket names and derives `broadcastFnName` as `${STACK_NAME}-broadcast`.
- SES `EmailTags` reject `/` characters. Only tags replace `/` with `--`. Headers and DynamoDB keep the original `templateKey`.
- Commit messages must follow [Conventional Commits](https://www.conventionalcommits.org/), enforced by commitlint. Allowed types are `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, and `revert`.

## Versioning and change management

This repository uses [Changesets](https://github.com/changesets/changesets) for versioning and changelogs. Core packages (`@mailshot/shared`, `@mailshot/handlers`, `@mailshot/cdk`, `@mailshot/mcp`, `@mailshot/sdk`, `@mailshot/email-components`, `@mailshot/ai`, `@mailshot/studio`, `@mailshot/skills`, `create-mailshot`) are linked and always version together. All publishable packages are public on npm.

### When to create a changeset

Create a changeset for any change that affects publishable package behavior, including features, bug fixes, refactors, and breaking changes. Skip changesets for docs-only, CI, or tooling changes that do not alter package code.

### Create a changeset without interactive prompts

`pnpm changeset` is interactive and cannot be run by AI agents. Write a Markdown file directly under `.changeset/<descriptive-kebab-name>.md`:

```markdown
---
"@mailshot/handlers": minor
"@mailshot/shared": minor
---

Add rate limit headers to SES sender responses
```

Follow these rules for the YAML frontmatter:

- List every changed package by its `name` field in `package.json`.
- Choose `patch` for bug fixes, `minor` for backward-compatible features, or `major` for breaking changes.
- Linked packages all receive the highest bump among the listed packages.
- Changesets ignores `@mailshot/tools`.

Follow these rules for the summary below the second `---`:

- Write one concise line describing the change for package users.
- Use imperative mood ("Add...", "Fix...", "Remove...").
- Changesets copies this text verbatim into `CHANGELOG.md`.

### Bump type guide

| Change type                                                | Bump    | Examples                                           |
| ---------------------------------------------------------- | ------- | -------------------------------------------------- |
| Bug fix, typo, minor correction                            | `patch` | Fix SES tag encoding, fix DynamoDB key format      |
| New feature, new handler, new config option                | `minor` | Add engagement tracking, add display name mappings |
| Breaking API or type change, removed feature, schema break | `major` | Change `Subscriber` shape, rename env var keys     |

### Automated releases with GitHub Actions and npm OIDC Trusted Publishing

`.github/workflows/release.yml` automates releases using Changesets and npm OIDC Trusted Publishing. No static `NPM_TOKEN` secret exists.

- **CI (`.github/workflows/ci.yml`).** Runs `pnpm build`, `pnpm test`, and `pnpm lint` on every pull request and push to `main`. Build before running tests so `packages/shared/dist` exists for downstream packages.
- **Release (`.github/workflows/release.yml`).** Runs on pushes to `main` and manual `workflow_dispatch` with `id-token: write`, Node.js 24, npm 11.5.1 or newer, and `NPM_CONFIG_PROVENANCE=true`.
  1. When `.changeset/*.md` files exist on `main`, `changesets/action` does not publish. It runs `pnpm version-packages` to consume changesets, bump linked versions, update `CHANGELOG.md` files via `@changesets/changelog-github`, and open or update the `chore: version packages` Release PR.
  2. When you merge the Release PR and no `.changeset/*.md` files remain, `changesets/action` runs `pnpm ci:publish` (`pnpm -r build && changeset publish`). It publishes unpublished versions via OIDC Trusted Publishing with cryptographic provenance, pushes `<pkg>@<version>` git tags, and creates GitHub Releases.
  3. When commits without changesets land on `main`, `changeset publish` detects that all versions exist on npm and exits cleanly as a no-op.
- **Website (`apps/docs`, `mailshot.dev`).** Vercel (`mailshot-docs`) deploys `apps/docs` on every push to `main`. Keep `pnpm-lock.yaml` in sync with `package.json` because Vercel runs `pnpm install --frozen-lockfile`.

### Rules for AI agents

1. Add a `.changeset/<kebab-name>.md` file in every PR that modifies publishable package code (`shared`, `handlers`, `cdk`, `mcp`, `sdk`, `email-components`, `ai`, `studio`, `skills`, `create-mailshot`).
2. Never bump versions manually or run `pnpm version-packages` on feature branches. Merge the PR containing `.changeset/*.md` into `main` so `.github/workflows/release.yml` updates the Release PR automatically.
3. Run `pnpm build && pnpm test && pnpm lint` before opening or merging a PR.
4. Never add `registry-url` to `actions/setup-node` or `NPM_TOKEN` to `release.yml`. Both override npm's OIDC Trusted Publishing handshake.
5. Never use `"latest"` in published package `dependencies`. Pin `^x.y.z` semver ranges and keep `pnpm-lock.yaml` in sync.

### Add a new publishable package

npm requires a package to exist on the registry at least once before you can bind a Trusted Publisher to it. Follow these steps when adding a new publishable package:

1. Configure `package.json` with `"publishConfig": { "access": "public" }` and omit `"private": true`. Add `"repository"` with `"type": "git"`, `"url": "https://github.com/mdwt/mailshot.git"`, and `"directory": "<pkg-dir>"` for npm provenance, plus an explicit `"files"` array listing only built artifacts.
2. Add the package name to the `linked` array in `.changeset/config.json`.
3. Publish version 1 once from a logged-in machine by running `npm login --registry=https://registry.npmjs.org/` and then `pnpm --filter <pkg> publish --access public --no-git-checks --registry=https://registry.npmjs.org/`.
4. Open `npmjs.com/package/<pkg>/access`, select **Trusted Publisher**, and select **GitHub Actions**. Bind owner `mdwt`, repository `mailshot`, workflow `release.yml`, and leave environment blank. All future releases publish automatically through OIDC.
