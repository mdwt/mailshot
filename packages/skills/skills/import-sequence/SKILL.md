---
description: Import an existing deployed sequence from AWS into local code. Use when the user wants to import, pull, download, or reconstruct a sequence from a live deployment. Trigger phrases: "import sequence", "pull sequence from AWS", "download sequence", "reconstruct sequence".
---

# Import sequence

Import a deployed sequence from AWS. This skill reconstructs `sequence.config.ts`, HTML templates, and supporting files from live Step Functions, S3, and EventBridge resources.

## Usage

```
/import-sequence                    # lists sequences, prompts for selection
/import-sequence trial-expiring     # imports a specific sequence
```

## Instructions

Follow this workflow in order.

### Step 1: List available sequences

Call the `list_sequences` MCP tool. Present the results as a numbered list showing:

- Sequence ID
- Whether a state machine exists
- Number of templates found

If the user provided a `sequenceId` argument, skip to Step 3.

### Step 2: Select a sequence

Ask the user which sequence to import and wait for their response.

### Step 3: Check for conflicts

Check whether `sequences/<sequenceId>/` already exists locally. If it does, warn the user and ask for confirmation before overwriting.

### Step 4: Export the sequence

Call the `export_sequence` MCP tool with the selected `sequenceId`. It returns:

- `definition`, the `SequenceDefinition` object (sender, trigger, steps, events, and `timeoutMinutes`)
- `templates`, an array of `{ key, html }` pairs from S3
- `warnings`, any issues encountered during export

Display any warnings to the user.

### Step 5: Generate files

Create the following files in `sequences/<sequenceId>/`.

#### `sequences/<sequenceId>/package.json`

```json
{
  "name": "<sequenceId>",
  "version": "0.0.0",
  "private": true,
  "type": "commonjs",
  "main": "dist/index.js",
  "types": "dist/index.d.ts",
  "scripts": {
    "build": "tsc && pnpm render",
    "render": "tsx src/render.ts",
    "typecheck": "tsc --noEmit",
    "test": "vitest run",
    "lint": "tsc --noEmit"
  },
  "devDependencies": {
    "@mailshot/shared": "^1.0.0",
    "@types/node": "^22.0.0",
    "tsx": "^4.21.0"
  }
}
```

Imported templates are plain HTML rather than `.tsx`, so omit React Email dependencies and the `dev` script.

#### `sequences/<sequenceId>/tsconfig.json`

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "outDir": "dist",
    "rootDir": "src"
  },
  "include": ["src"]
}
```

Omit `"jsx": "react-jsx"` because this package contains no `.tsx` templates.

#### `sequences/<sequenceId>/sequence.config.ts`

Generate this file from the exported `definition` object:

- Import `SequenceDefinition` from `@mailshot/shared`.
- Export default with `satisfies SequenceDefinition`.
- Format each step in `steps` on its own lines.
- Include `id`, `sender`, `trigger`, `timeoutMinutes`, `steps`, and `events` (when present) from the export. If `sender.fromEmail` or `sender.fromName` is empty, ask the user for verified sender values before writing the file.

Example output:

```typescript
import type { SequenceDefinition } from "@mailshot/shared";

export default {
  id: "trial-expiring",
  sender: {
    fromEmail: "team@example.com",
    fromName: "Example Team",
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
  ],
} satisfies SequenceDefinition;
```

#### `sequences/<sequenceId>/src/emails/<name>.html`

Write one HTML file per exported template. Strip the `<sequenceId>/` prefix from each template key to get `<name>`. For example, write template key `trial-expiring/warning` to `src/emails/warning.html`.

#### `sequences/<sequenceId>/src/render.ts`

Create a copy script that writes `.html` files directly to `build/<sequenceId>/templates/<name>.html` (CDK uploads that directory under the `<sequenceId>/` S3 prefix, so do not nest `<sequenceId>` a second time):

```typescript
import * as fs from "node:fs";
import * as path from "node:path";
import config from "../sequence.config.js";

const EMAILS_DIR = path.join(__dirname, "emails");
const OUT_DIR = path.join(__dirname, `../../../build/${config.id}/templates`);

fs.mkdirSync(OUT_DIR, { recursive: true });

const files = fs.readdirSync(EMAILS_DIR).filter((f) => f.endsWith(".html"));

for (const file of files) {
  const name = path.basename(file, ".html");
  const src = path.join(EMAILS_DIR, file);
  const dest = path.join(OUT_DIR, `${name}.html`);
  fs.copyFileSync(src, dest);
  console.log(`Copied ${name}.html to build/${config.id}/templates/${name}.html`);
}
```

### Step 6: Install dependencies

Run:

```bash
pnpm install
```

### Step 7: Build and validate

Run:

```bash
pnpm --filter <sequenceId> build
```

When the build succeeds, run `/validate-sequence <sequenceId>` to confirm the imported sequence passes all checks.

### Step 8: Report results

Summarize the import:

- Sequence ID
- Step count and breakdown by step type
- Number of templates imported
- Number of fire-and-forget events, if any
- Any warnings from the export
- Note that imported templates are plain HTML rather than React Email `.tsx`, so they deploy normally without `email dev` and can be converted to React Email later
