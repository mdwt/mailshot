# Plugins: webhook Lambdas hooked into a mailshot stack

Date: 2026-09-28

## Goal

A user project can add a plugin the same way it adds a sequence: drop a directory under `plugins/`, write one handler function, deploy. The framework owns the Lambda, the public URL, IAM, environment wiring, discovery, and bundling. A `create-plugin` skill scaffolds the directory, verifies it typechecks and synthesizes, and leaves the user with a stub to fill in.

A plugin is a Lambda with a public Function URL. It receives an HTTP request from an external system (a webhook), runs the user's code, and returns an HTTP response. Inside the handler the user gets a ready-made `@mailshot/sdk` client wired to the stack's event bus and Lambdas, plus any secrets they listed in the plugin config.

Two decisions already made in the design conversation:

- Plugins are code with a runtime context, not declarative rules.
- Request authentication is handler-owned. The framework passes the raw body, headers, and named secrets. It does not verify signatures.

## Deliverables

1. `@mailshot/sdk` — new package. Explicit-config client over the existing public surfaces, plus `definePlugin()`.
2. `@mailshot/shared` — `PluginDefinition` type and the `MAILSHOT_*` environment variable name constants.
3. `@mailshot/cdk` — `loadPluginConfigs()`, `PluginsConstruct`, `plugins` prop on `MailshotStack`.
4. `create-mailshot` scaffold template — `plugins/*` in the workspace, one line in `bin/app.ts`.
5. `@mailshot/skills` — new `create-plugin` skill; `deploy` skill prints plugin URLs.
6. Docs page and CLAUDE.md updates.

## Plugin directory layout

```
plugins/<id>/
  package.json          workspace package named <id>
  tsconfig.json         extends ../../tsconfig.base.json
  plugin.config.ts      exports default PluginDefinition
  src/handler.ts        exports `handler` built with definePlugin()
```

`plugin.config.ts` must sit at the plugin root, not inside `src/`, mirroring `sequence.config.ts`.

### `PluginDefinition` (in `@mailshot/shared`)

```ts
export interface PluginDefinition {
  id: string; // kebab-case, unique across plugins, used in resource names
  env?: string[]; // .env keys to pass through to the Lambda, verbatim
}
```

Nothing else is configurable. Memory, timeout, and runtime are fixed by the construct.

### `plugin.config.ts`

```ts
import type { PluginDefinition } from "@mailshot/shared";

export default {
  id: "webinar-platform",
  env: ["WEBINAR_WEBHOOK_SECRET"],
} satisfies PluginDefinition;
```

### `src/handler.ts`

```ts
import { definePlugin } from "@mailshot/sdk/plugin";

export const handler = definePlugin(async (req, ctx) => {
  // verify req.headers / req.rawBody with ctx.env.WEBINAR_WEBHOOK_SECRET
  const body = req.json<{ email: string; firstName: string }>();
  await ctx.mailshot.emit("webinar.attended", body);
  return { statusCode: 200 };
});
```

### `package.json`

```json
{
  "name": "<id>",
  "version": "0.0.0",
  "private": true,
  "type": "commonjs",
  "scripts": {
    "typecheck": "tsc --noEmit",
    "build": "tsc --noEmit"
  },
  "dependencies": {
    "@mailshot/sdk": "^1.0.0",
    "@mailshot/shared": "^1.0.0"
  },
  "devDependencies": {
    "@types/node": "^22.0.0",
    "typescript": "^5.9.0"
  }
}
```

`build` is a typecheck only. The Lambda is bundled from source by esbuild at deploy time, the same as the built-in handlers. A plugin package exists so `pnpm -r typecheck` covers it and so its dependencies resolve for esbuild.

### `tsconfig.json`

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": { "rootDir": ".", "noEmit": true },
  "include": ["src", "plugin.config.ts"]
}
```

## `@mailshot/sdk`

New package at `packages/sdk`. CommonJS, Node16 resolution, same conventions as the other packages. Joins the `linked` group in `.changeset/config.json` so it versions with the rest.

Two entry points:

- `@mailshot/sdk` — the `Mailshot` client.
- `@mailshot/sdk/plugin` — `definePlugin()` and the plugin request/response/context types.

### `Mailshot` client

```ts
export interface MailshotConfig {
  eventBusName: string;
  tagsFnName: string;
  broadcastFnName: string;
  region?: string; // passed to the AWS clients; omit to use the ambient region
  source?: string; // EventBridge `source` on emitted events, default "mailshot"
}

export class Mailshot {
  constructor(config: MailshotConfig);
  emit(detailType: string, detail: Record<string, unknown>): Promise<void>;
  tags(email: string, action: TagsAction, tags: string[]): Promise<TagsResult>;
  subscribe(subscriber: Subscriber): Promise<void>;
  broadcast(input: BroadcastInput): Promise<BroadcastResult>;
}
```

Each method maps 1:1 to a surface that already exists. No new behaviour is introduced.

| Method      | What it does                                                                                                                                                                                                                  |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `emit`      | `PutEvents` on the bus with `DetailType = detailType`, `Detail = JSON.stringify(detail)`. Throws if `FailedEntryCount > 0`.                                                                                                   |
| `tags`      | `Invoke` the tags Lambda with `TagsInput`. Throws on `FunctionError` with the Lambda's `errorMessage`. Returns the parsed `TagsResult`.                                                                                       |
| `subscribe` | `emit("subscriber.subscribed", subscriber)`. The existing `subscriber-subscribed` rule upserts the profile. This is asynchronous; a `tags` call for a brand-new email immediately after can race the upsert. The doc says so. |
| `broadcast` | `Invoke` the broadcast Lambda with `BroadcastInput`. Same error handling as `tags`. Returns the parsed payload.                                                                                                               |

Constraints:

- The constructor takes explicit config. The client never reads `.env`, never reads `process.env`, and never derives function names from a stack name. Callers pass the names they have.
- Types (`TagsAction`, `TagsResult`, `Subscriber`, `BroadcastInput`) come from `@mailshot/shared`. `BroadcastResult` is today a private interface in `packages/handlers/src/handlers/broadcast.ts`. Move it to `@mailshot/shared` and import it in both the handler and the SDK.
- AWS clients (`@aws-sdk/client-eventbridge`, `@aws-sdk/client-lambda`) are regular dependencies. Clients are created once per `Mailshot` instance.

### `definePlugin()`

```ts
export interface PluginRequest {
  method: string;
  path: string;
  headers: Record<string, string>; // lower-cased keys
  query: Record<string, string>;
  rawBody: string; // decoded if the event was base64
  json<T = unknown>(): T; // JSON.parse(rawBody); throws on invalid JSON
}

export interface PluginResponse {
  statusCode?: number; // default 200
  headers?: Record<string, string>;
  body?: string | Record<string, unknown>; // objects are JSON-serialised with content-type application/json
}

export interface PluginContext {
  mailshot: Mailshot;
  env: Record<string, string>; // the keys listed in PluginDefinition.env
}

export type PluginHandler = (
  req: PluginRequest,
  ctx: PluginContext,
) => Promise<PluginResponse | void>;

export function definePlugin(handler: PluginHandler): LambdaFunctionUrlHandler;
```

Behaviour:

- Builds `PluginContext` once at module load from the `MAILSHOT_*` environment variables the construct injects (names below). Missing variables throw at cold start with the variable name in the message.
- `ctx.env` is populated from `MAILSHOT_PLUGIN_ENV_KEYS` (comma-separated list the construct injects) by reading each named key from `process.env`. Unlisted keys are not copied. The handler can still read `process.env` directly.
- Adapts a Function URL payload-2.0 event into `PluginRequest`. Base64 bodies are decoded. A missing body is an empty string.
- `void` return becomes `{ statusCode: 200 }`. An object `body` is JSON-serialised and `content-type: application/json` is set unless the handler set its own.
- A thrown error is logged with the plugin id and returned as `{ statusCode: 500, body: { error: "Internal error" } }`. Error details never go to the caller.

## Environment contract (constants in `@mailshot/shared`)

The construct sets these on every plugin Lambda. `definePlugin()` reads them. The prefix keeps them apart from any key a user passes through.

| Variable                     | Value                                |
| ---------------------------- | ------------------------------------ |
| `MAILSHOT_STACK_NAME`        | `config.stackName`                   |
| `MAILSHOT_EVENT_BUS_NAME`    | event bus name                       |
| `MAILSHOT_TABLE_NAME`        | main table name                      |
| `MAILSHOT_EVENTS_TABLE_NAME` | events table name                    |
| `MAILSHOT_TAGS_FN_NAME`      | tags Lambda function name            |
| `MAILSHOT_BROADCAST_FN_NAME` | broadcast Lambda function name       |
| `MAILSHOT_PLUGIN_ID`         | `PluginDefinition.id`                |
| `MAILSHOT_PLUGIN_ENV_KEYS`   | comma-joined `PluginDefinition.env`  |
| each key in `env`            | `process.env[key]` at synth time     |
| `NODE_OPTIONS`, `LOG_LEVEL`  | same values as the built-in handlers |

Table names are injected so a handler that wants raw DynamoDB access through the AWS SDK has them. The `Mailshot` client does not use them.

## `@mailshot/cdk`

### `loadPluginConfigs(pluginsDir?)`

Exported at `@mailshot/cdk/load-plugins`, beside `load-sequences`. Scans `<pluginsDir ?? cwd>/plugins/*/plugin.config.ts`, requires each, takes `mod.default ?? mod.plugin`. Returns `PluginDefinition[]`; returns `[]` when the directory does not exist.

Validation, each failure throws with the config path in the message:

- `id` present, matches `/^[a-z0-9]+(-[a-z0-9]+)*$/`, unique across plugins.
- `src/handler.ts` exists next to the config.
- `env`, when present, is an array of non-empty strings, and every key has a non-empty value in `process.env` at synth time.

### `MailshotStackProps.plugins?: PluginDefinition[]`

Optional, default `[]`. `pluginsPath?: string` beside `handlersPath` for tests; default `path.resolve(process.cwd(), "plugins")`.

### `PluginsConstruct` (`lib/constructs/plugins.ts`)

Props: `stackName`, `plugins`, `pluginsPath`, `table`, `eventsTable`, `eventBus`, `tagsFn`, `broadcastFn`, `logLevel?`.

Per plugin:

- `NodejsFunction` with id `Plugin<PascalId>`, `functionName: <stackName>-plugin-<id>`, entry `<pluginsPath>/<id>/src/handler.ts`, handler `handler`, Node 22, 256 MB, 30 s timeout. Bundling options are the same as `commonBundling` in `lambdas.ts` with `@aws-sdk/client-lambda` added to `externalModules`. Move `commonBundling` into a shared module so both constructs import it rather than duplicating it.
- Environment as in the contract table.
- Grants: `eventBus.grantPutEventsTo(fn)`, `tagsFn.grantInvoke(fn)`, `broadcastFn.grantInvoke(fn)`, `table.grantReadWriteData(fn)`, `eventsTable.grantReadData(fn)`.
- Function URL, `authType: NONE`.
- `CfnOutput` id `Plugin<PascalId>Url`, value the URL.

Exposes `functions: Map<string, NodejsFunction>` and `urls: Map<string, string>` keyed by plugin id.

`MailshotStack` creates it after `EventBusConstruct`, and captures the event bus construct in a variable so it can pass `eventBus.eventBus`. `EventBusConstruct` is currently created with a bare `new` and discarded; assigning it is the only change there.

## Scaffold template (`packages/create/template`)

- `pnpm-workspace.yaml` adds `plugins/*`.
- `bin/app.ts` imports `loadPluginConfigs` from `@mailshot/cdk/load-plugins` and passes `plugins: loadPluginConfigs()`.
- `plugins/.gitkeep`.
- `README.md` and `CLAUDE.md` gain a Plugins section: layout, the `definePlugin` contract, where the URL comes from, and that `/create-plugin` is the way to add one.

The framework repo's own `packages/cdk/bin/app.ts` gets the same `plugins:` line so contributors can test plugins in-repo.

## `create-plugin` skill

`packages/skills/skills/create-plugin/SKILL.md`. Front-matter trigger phrases: "create a plugin", "add a plugin", "new plugin", "add a webhook", "new webhook", "hook up <platform> webhooks".

Steps the skill instructs:

1. Parse: `id` (kebab-case), what the webhook receives, which `.env` keys hold its secrets. Ask for anything missing. Confirm the parsed interpretation before writing files.
2. If `pnpm-workspace.yaml` lacks `plugins/*`, add it. If `bin/app.ts` lacks `loadPluginConfigs`, add the import and the `plugins:` prop. Both cases exist for projects scaffolded before this feature.
3. Write the four files from the layout section. The handler stub returns `{ statusCode: 200 }` and contains a comment marking where verification and the user's logic go. If the user named the platform and its signing scheme is known, generate the verification code against `ctx.env.<KEY>`; otherwise leave the comment.
4. Append each `env` key to `.env.example` with an empty value. Tell the user to set them in `.env`; do not write `.env`.
5. Run `pnpm install`, `pnpm typecheck`, `pnpm synth`. Report failures and stop.
6. Report: files written, the env keys to fill in, that `/deploy` deploys it, and that the URL appears as the `Plugin<PascalId>Url` stack output.

The skill does not deploy.

### `deploy` skill

After a successful deploy, list every `Plugin*Url` output so the user can paste the URL into the external platform.

## Docs

- `apps/docs/content/docs/plugins.mdx` (registered in `meta.json`) covers the layout, `PluginDefinition`, the `definePlugin` contract, the `Mailshot` client, the environment contract, and the skill.
- Root `CLAUDE.md`: add `sdk` to the package list, add `plugins` to the CDK constructs list, add the plugin data-flow entry, add `@mailshot/sdk` to the linked group note.
- `apps/docs/app/llms.txt` links the new page.

## Testing

- `packages/sdk`: unit tests with `aws-sdk-client-mock` (new dev dependency, not used elsewhere in the repo yet) for every `Mailshot` method: command shape, error mapping for `FailedEntryCount` and `FunctionError`. `definePlugin` tests: payload-2.0 mapping, base64 body, `json()` on invalid body, `void` return, object body serialisation, thrown error to 500, missing `MAILSHOT_*` variable at load.
- `packages/cdk`: `loadPluginConfigs` tests against fixture directories for every validation rule. A synth test with `aws-cdk-lib/assertions` that a stack with one plugin has a Lambda named `<stack>-plugin-<id>`, a Function URL with `AuthType: NONE`, the `MAILSHOT_*` variables, the passed-through key, and PutEvents plus Invoke permissions.
- `packages/create`: new vitest test that reads the embedded template and asserts `plugins/*` is in the workspace file and `bin/app.ts` contains the `loadPluginConfigs` import and the `plugins:` prop.

## Changeset

```markdown
---
"@mailshot/sdk": minor
"@mailshot/shared": minor
"@mailshot/handlers": minor
"@mailshot/cdk": minor
"@mailshot/skills": minor
"create-mailshot": minor
---

Add plugins: auto-discovered webhook Lambdas under plugins/ with a public URL, a @mailshot/sdk client injected as context, and a create-plugin skill
```
