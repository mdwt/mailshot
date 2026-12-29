import { spawn } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import * as vm from "node:vm";
import * as esbuild from "esbuild";
import { parseEnvFile } from "@mailshot/sdk/admin";
import type {
  EmailTemplateSpecDocument,
  SequenceDefinition,
  SequenceStep,
  SenderConfig,
  SubscriberMapping,
} from "@mailshot/shared";

export interface LocalTemplateEntry {
  key: string;
  htmlPath?: string;
  textPath?: string;
  specPath?: string;
  hasHtml: boolean;
  hasSpec: boolean;
  updatedAt?: string;
}

export interface LocalSequenceEntry {
  dir: string;
  id: string;
  definition: SequenceDefinition | null;
  rawSource: string;
  canonical: boolean;
  templates: LocalTemplateEntry[];
  error?: string;
}

export type ProjectCommandStep = "validate" | "build" | "diff" | "deploy" | "teardown";

export interface ProjectCommandChunk {
  stream: "stdout" | "stderr";
  text: string;
}

export interface ProjectCommandResult {
  step: ProjectCommandStep;
  command: string;
  args: string[];
  exitCode: number;
  stdout: string;
  stderr: string;
  durationMs: number;
  ok: boolean;
}

const SAFE_SEGMENT = /^[a-zA-Z0-9._-]+$/;

function assertSafeSegment(segment: string, label: string): string {
  const trimmed = segment.trim();
  if (!trimmed || trimmed === "." || trimmed === ".." || !SAFE_SEGMENT.test(trimmed)) {
    throw new Error(`Invalid ${label}: "${segment}"`);
  }
  return trimmed;
}

async function evaluateSequenceConfig(
  configPath: string,
  env: Record<string, string>,
): Promise<SequenceDefinition> {
  const result = await esbuild.build({
    entryPoints: [configPath],
    bundle: true,
    platform: "node",
    format: "cjs",
    target: "node22",
    write: false,
    logLevel: "silent",
    external: ["@mailshot/*"],
  });

  const code = result.outputFiles?.[0]?.text;
  if (!code) {
    throw new Error(`esbuild produced no output for ${configPath}`);
  }

  const moduleObj: { exports: Record<string, unknown> } = { exports: {} };
  const builtinModules: Record<string, unknown> = {
    fs,
    "node:fs": fs,
    path,
    "node:path": path,
  };
  const sandboxRequire = (specifier: string): unknown => {
    if (specifier in builtinModules) {
      return builtinModules[specifier];
    }
    if (specifier.startsWith("@mailshot/")) {
      return {};
    }
    throw new Error(`Unsupported runtime import "${specifier}" in sequence.config.ts`);
  };

  const context = vm.createContext({
    module: moduleObj,
    exports: moduleObj.exports,
    require: sandboxRequire,
    __filename: configPath,
    __dirname: path.dirname(configPath),
    process: {
      env: { ...env },
      cwd: () => path.dirname(configPath),
    },
    console,
  });

  const script = new vm.Script(code, { filename: configPath });
  script.runInContext(context, { timeout: 2000 });

  const exported = moduleObj.exports;
  const candidate = (exported.default ?? exported.sequence ?? exported) as
    | SequenceDefinition
    | undefined;

  if (!candidate || typeof candidate !== "object" || !candidate.id) {
    throw new Error(
      "sequence.config.ts must export a default or named 'sequence' SequenceDefinition with an 'id'.",
    );
  }

  return candidate;
}

function collectLocalTemplates(
  projectDir: string,
  seqId: string,
  seqDirName: string,
): LocalTemplateEntry[] {
  const byKey = new Map<string, LocalTemplateEntry>();

  const ensure = (key: string): LocalTemplateEntry => {
    let entry = byKey.get(key);
    if (!entry) {
      entry = { key, hasHtml: false, hasSpec: false };
      byKey.set(key, entry);
    }
    return entry;
  };

  const buildTemplatesDir = path.join(projectDir, "build", seqId, "templates");
  if (fs.existsSync(buildTemplatesDir)) {
    for (const file of fs.readdirSync(buildTemplatesDir)) {
      const fullPath = path.join(buildTemplatesDir, file);
      const stat = fs.statSync(fullPath);
      if (!stat.isFile()) continue;

      if (file.endsWith(".html")) {
        const name = file.slice(0, -".html".length);
        const entry = ensure(`${seqId}/${name}`);
        entry.htmlPath = fullPath;
        entry.hasHtml = true;
        entry.updatedAt = stat.mtime.toISOString();
      } else if (file.endsWith(".txt")) {
        const name = file.slice(0, -".txt".length);
        const entry = ensure(`${seqId}/${name}`);
        entry.textPath = fullPath;
      } else if (file.endsWith(".email.json")) {
        const name = file.slice(0, -".email.json".length);
        const entry = ensure(`${seqId}/${name}`);
        entry.specPath = fullPath;
        entry.hasSpec = true;
        if (!entry.updatedAt) entry.updatedAt = stat.mtime.toISOString();
      }
    }
  }

  const specsDir = path.join(projectDir, "sequences", seqDirName, "specs");
  if (fs.existsSync(specsDir)) {
    for (const file of fs.readdirSync(specsDir)) {
      if (!file.endsWith(".email.json")) continue;
      const fullPath = path.join(specsDir, file);
      const stat = fs.statSync(fullPath);
      if (!stat.isFile()) continue;
      const name = file.slice(0, -".email.json".length);
      const entry = ensure(`${seqId}/${name}`);
      entry.specPath = fullPath;
      entry.hasSpec = true;
      if (!entry.updatedAt) entry.updatedAt = stat.mtime.toISOString();
    }
  }

  return [...byKey.values()].sort((a, b) => a.key.localeCompare(b.key));
}

/**
 * Discover and evaluate all sequences/ * /sequence.config.ts files in a local Mailshot project.
 */
export async function listLocalSequences(projectDir: string): Promise<LocalSequenceEntry[]> {
  const sequencesDir = path.join(projectDir, "sequences");
  if (!fs.existsSync(sequencesDir)) {
    return [];
  }

  const env = readProjectEnv(projectDir);
  const entries: LocalSequenceEntry[] = [];

  for (const dirent of fs.readdirSync(sequencesDir, { withFileTypes: true })) {
    if (!dirent.isDirectory()) continue;

    const configPath = path.join(sequencesDir, dirent.name, "sequence.config.ts");
    if (!fs.existsSync(configPath)) continue;

    const rawSource = fs.readFileSync(configPath, "utf-8");

    try {
      const definition = await evaluateSequenceConfig(configPath, env);
      const canonicalSource = generateCanonicalSequenceSource(definition);
      const canonical = normalizeWhitespace(rawSource) === normalizeWhitespace(canonicalSource);
      const templates = collectLocalTemplates(projectDir, definition.id, dirent.name);

      entries.push({
        dir: dirent.name,
        id: definition.id,
        definition,
        rawSource,
        canonical,
        templates,
      });
    } catch (err) {
      entries.push({
        dir: dirent.name,
        id: dirent.name,
        definition: null,
        rawSource,
        canonical: false,
        templates: collectLocalTemplates(projectDir, dirent.name, dirent.name),
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return entries.sort((a, b) => a.id.localeCompare(b.id));
}

function normalizeWhitespace(input: string): string {
  return input.replace(/\r\n/g, "\n").trim();
}

function quote(value: string): string {
  return JSON.stringify(value);
}

function indent(level: number): string {
  return "  ".repeat(level);
}

function formatSender(sender: SenderConfig, level: number): string {
  const pad = indent(level);
  const inner = indent(level + 1);
  const lines: string[] = [
    `${inner}fromEmail: ${quote(sender.fromEmail)},`,
    `${inner}fromName: ${quote(sender.fromName)},`,
  ];
  if (sender.replyToEmail !== undefined) {
    lines.push(`${inner}replyToEmail: ${quote(sender.replyToEmail)},`);
  }
  if (sender.captureReplies !== undefined) {
    lines.push(`${inner}captureReplies: ${String(sender.captureReplies)},`);
  }
  if (sender.forwardRepliesTo !== undefined) {
    lines.push(`${inner}forwardRepliesTo: ${quote(sender.forwardRepliesTo)},`);
  }
  if (sender.listUnsubscribe !== undefined) {
    lines.push(`${inner}listUnsubscribe: ${String(sender.listUnsubscribe)},`);
  }
  return `{\n${lines.join("\n")}\n${pad}}`;
}

function formatMapping(mapping: SubscriberMapping, level: number): string {
  const pad = indent(level);
  const inner = indent(level + 1);
  const lines: string[] = [
    `${inner}email: ${quote(mapping.email)},`,
    `${inner}firstName: ${quote(mapping.firstName)},`,
  ];
  if (mapping.attributes !== undefined) {
    lines.push(`${inner}attributes: ${quote(mapping.attributes)},`);
  }
  return `{\n${lines.join("\n")}\n${pad}}`;
}

function formatSteps(steps: SequenceStep[], level: number): string {
  if (steps.length === 0) return "[]";
  const pad = indent(level);
  const items = steps.map((step) => formatStep(step, level + 1));
  return `[\n${items.join(",\n")},\n${pad}]`;
}

function formatStep(step: SequenceStep, level: number): string {
  const pad = indent(level);
  const inner = indent(level + 1);
  const lines: string[] = [`${inner}type: ${quote(step.type)},`];

  if (step.type === "send") {
    if (step.variants && step.variants.length > 0) {
      const variantLines = step.variants.map(
        (v) =>
          `${indent(level + 2)}{ templateKey: ${quote(v.templateKey)}, subject: ${quote(v.subject)} }`,
      );
      lines.push(`${inner}variants: [\n${variantLines.join(",\n")},\n${inner}],`);
    } else {
      if (step.templateKey !== undefined) {
        lines.push(`${inner}templateKey: ${quote(step.templateKey)},`);
      }
      if (step.subject !== undefined) {
        lines.push(`${inner}subject: ${quote(step.subject)},`);
      }
    }
  } else if (step.type === "wait") {
    if (step.days !== undefined) lines.push(`${inner}days: ${step.days},`);
    if (step.hours !== undefined) lines.push(`${inner}hours: ${step.hours},`);
    if (step.minutes !== undefined) lines.push(`${inner}minutes: ${step.minutes},`);
  } else if (step.type === "condition") {
    lines.push(`${inner}check: ${quote(step.check)},`);
    if (step.field !== undefined) lines.push(`${inner}field: ${quote(step.field)},`);
    if (step.value !== undefined) lines.push(`${inner}value: ${quote(step.value)},`);
    if (step.templateKey !== undefined) {
      lines.push(`${inner}templateKey: ${quote(step.templateKey)},`);
    }
    lines.push(`${inner}then: ${formatSteps(step.then, level + 1)},`);
    if (step.else && step.else.length > 0) {
      lines.push(`${inner}else: ${formatSteps(step.else, level + 1)},`);
    }
  } else if (step.type === "choice") {
    lines.push(`${inner}field: ${quote(step.field)},`);
    const branchItems = step.branches.map((branch) => {
      const bPad = indent(level + 2);
      const bInner = indent(level + 3);
      return `${bPad}{\n${bInner}value: ${quote(branch.value)},\n${bInner}steps: ${formatSteps(branch.steps, level + 3)},\n${bPad}}`;
    });
    lines.push(`${inner}branches: [\n${branchItems.join(",\n")},\n${inner}],`);
    if (step.default && step.default.length > 0) {
      lines.push(`${inner}default: ${formatSteps(step.default, level + 1)},`);
    }
  }

  return `${pad}{\n${lines.join("\n")}\n${pad}}`;
}

/**
 * Serialize a SequenceDefinition into clean, canonical TypeScript source for sequence.config.ts.
 */
export function generateCanonicalSequenceSource(def: SequenceDefinition): string {
  const fields: string[] = [`  id,`, `  sender: ${formatSender(def.sender, 1)},`];

  if (def.transactional !== undefined) {
    fields.push(`  transactional: ${String(def.transactional)},`);
  }

  fields.push(
    `  trigger: {\n    detailType: ${quote(def.trigger.detailType)},\n    subscriberMapping: ${formatMapping(def.trigger.subscriberMapping, 2)},\n  },`,
  );
  fields.push(`  timeoutMinutes: ${def.timeoutMinutes},`);
  fields.push(`  steps: ${formatSteps(def.steps, 1)},`);

  if (def.events && def.events.length > 0) {
    const eventItems = def.events.map((ev) => {
      const evLines = [
        `      detailType: ${quote(ev.detailType)},`,
        `      templateKey: ${quote(ev.templateKey)},`,
        `      subject: ${quote(ev.subject)},`,
      ];
      if (ev.subscriberMapping) {
        evLines.push(`      subscriberMapping: ${formatMapping(ev.subscriberMapping, 3)},`);
      }
      return `    {\n${evLines.join("\n")}\n    }`;
    });
    fields.push(`  events: [\n${eventItems.join(",\n")},\n  ],`);
  }

  if (def.exitOn && def.exitOn.length > 0) {
    const exitItems = def.exitOn.map((ex) => {
      const exLines = [`      detailType: ${quote(ex.detailType)},`];
      if (ex.subscriberMapping) {
        exLines.push(`      subscriberMapping: ${formatMapping(ex.subscriberMapping, 3)},`);
      }
      return `    {\n${exLines.join("\n")}\n    }`;
    });
    fields.push(`  exitOn: [\n${exitItems.join(",\n")},\n  ],`);
  }

  return [
    `import type { SequenceDefinition } from "@mailshot/shared";`,
    ``,
    `const id = ${quote(def.id)};`,
    ``,
    `const sequence: SequenceDefinition = {`,
    ...fields,
    `};`,
    ``,
    `export default sequence;`,
    ``,
  ].join("\n");
}

/**
 * Write a SequenceDefinition to sequences/<dir>/sequence.config.ts.
 */
export function saveLocalSequence(
  projectDir: string,
  dir: string,
  def: SequenceDefinition,
): { configPath: string; source: string } {
  const safeDir = assertSafeSegment(dir, "sequence directory");
  const targetDir = path.join(projectDir, "sequences", safeDir);
  fs.mkdirSync(targetDir, { recursive: true });

  const configPath = path.join(targetDir, "sequence.config.ts");
  const source = generateCanonicalSequenceSource(def);
  fs.writeFileSync(configPath, source, "utf-8");

  return { configPath, source };
}

/**
 * Save a rendered template (.html, optional .txt, and optional .email.json spec)
 * into build/<seqId>/templates/ and sequences/<seqId>/specs/.
 */
export function saveLocalTemplate(
  projectDir: string,
  templateKey: string,
  html: string,
  text?: string,
  spec?: EmailTemplateSpecDocument | Record<string, unknown>,
): { htmlPath: string; textPath?: string; specPath?: string } {
  const normalizedKey = templateKey.replace(/^\/+|\/+$/g, "");
  const parts = normalizedKey.split("/");
  const seqId = assertSafeSegment(parts.length > 1 ? parts[0]! : "broadcasts", "sequence id");
  const templateName = assertSafeSegment(
    (parts.length > 1 ? parts.slice(1).join("-") : parts[0]!).replace(
      /\.(html|txt|email\.json)$/i,
      "",
    ),
    "template name",
  );

  const buildDir = path.join(projectDir, "build", seqId, "templates");
  fs.mkdirSync(buildDir, { recursive: true });

  const htmlPath = path.join(buildDir, `${templateName}.html`);
  fs.writeFileSync(htmlPath, html, "utf-8");

  let textPath: string | undefined;
  if (typeof text === "string") {
    textPath = path.join(buildDir, `${templateName}.txt`);
    fs.writeFileSync(textPath, text, "utf-8");
  }

  let specPath: string | undefined;
  if (spec) {
    const serialized = `${JSON.stringify(spec, null, 2)}\n`;
    const buildSpecPath = path.join(buildDir, `${templateName}.email.json`);
    fs.writeFileSync(buildSpecPath, serialized, "utf-8");

    const seqSpecsDir = path.join(projectDir, "sequences", seqId, "specs");
    fs.mkdirSync(seqSpecsDir, { recursive: true });
    specPath = path.join(seqSpecsDir, `${templateName}.email.json`);
    fs.writeFileSync(specPath, serialized, "utf-8");
  }

  return { htmlPath, textPath, specPath };
}

/**
 * Read key-value pairs from the project's .env file.
 */
export function readProjectEnv(projectDir: string): Record<string, string> {
  return parseEnvFile(path.join(projectDir, ".env"));
}

function formatEnvValue(value: string): string {
  if (/[\s#"'`]/.test(value)) {
    return JSON.stringify(value);
  }
  return value;
}

/**
 * Update keys in <projectDir>/.env while preserving comments, blank lines,
 * and existing key ordering. Pass null to remove a key.
 */
export function writeProjectEnv(
  projectDir: string,
  updates: Record<string, string | null | undefined>,
): Record<string, string> {
  const envPath = path.join(projectDir, ".env");
  const existingContent = fs.existsSync(envPath) ? fs.readFileSync(envPath, "utf-8") : "";
  const lines = existingContent.length > 0 ? existingContent.split(/\r?\n/) : [];
  const handled = new Set<string>();
  const nextLines: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      nextLines.push(line);
      continue;
    }

    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) {
      nextLines.push(line);
      continue;
    }

    const key = trimmed.slice(0, eqIdx).trim();
    if (!(key in updates)) {
      nextLines.push(line);
      continue;
    }

    handled.add(key);
    const nextValue = updates[key];
    if (nextValue === null || nextValue === undefined) {
      delete process.env[key];
      continue;
    }

    nextLines.push(`${key}=${formatEnvValue(nextValue)}`);
    process.env[key] = nextValue;
  }

  const additions: string[] = [];
  for (const [key, value] of Object.entries(updates)) {
    if (handled.has(key) || value === null || value === undefined) continue;
    additions.push(`${key}=${formatEnvValue(value)}`);
    process.env[key] = value;
  }

  if (additions.length > 0) {
    if (nextLines.length > 0 && nextLines[nextLines.length - 1] !== "") {
      nextLines.push("");
    }
    nextLines.push(...additions);
  }

  const output = `${nextLines.join("\n").replace(/\n+$/, "")}\n`;
  fs.writeFileSync(envPath, output, "utf-8");

  return readProjectEnv(projectDir);
}

function resolveProjectCommand(
  projectDir: string,
  step: ProjectCommandStep,
): { command: string; args: string[] } {
  let scripts: Record<string, string> = {};
  const pkgPath = path.join(projectDir, "package.json");
  if (fs.existsSync(pkgPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(pkgPath, "utf-8")) as {
        scripts?: Record<string, string>;
      };
      scripts = parsed.scripts ?? {};
    } catch {
      scripts = {};
    }
  }

  switch (step) {
    case "validate":
      return {
        command: "pnpm",
        args: scripts.typecheck ? ["run", "typecheck"] : ["exec", "tsc", "--noEmit"],
      };
    case "build":
      return {
        command: "pnpm",
        args: scripts.build ? ["run", "build"] : ["-r", "build"],
      };
    case "diff":
      return {
        command: "pnpm",
        args: scripts["cdk:diff"] ? ["run", "cdk:diff"] : ["exec", "dotenv", "--", "cdk", "diff"],
      };
    case "deploy":
      return {
        command: "pnpm",
        args: scripts["cdk:deploy"]
          ? ["run", "cdk:deploy"]
          : ["exec", "dotenv", "--", "cdk", "deploy", "--require-approval", "never"],
      };
    case "teardown":
      return {
        command: "pnpm",
        args: scripts["cdk:destroy"]
          ? ["run", "cdk:destroy"]
          : ["exec", "dotenv", "--", "cdk", "destroy", "--force"],
      };
  }
}

/**
 * Execute a whitelisted Mailshot project lifecycle command and collect output.
 */
export async function runProjectCommand(
  projectDir: string,
  step: ProjectCommandStep,
  options?: {
    onChunk?: (chunk: ProjectCommandChunk) => void;
    signal?: AbortSignal;
  },
): Promise<ProjectCommandResult> {
  const { command, args } = resolveProjectCommand(projectDir, step);
  const startedAt = Date.now();
  const projectEnv = readProjectEnv(projectDir);

  return new Promise<ProjectCommandResult>((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: projectDir,
      shell: false,
      env: {
        ...projectEnv,
        ...process.env,
        FORCE_COLOR: "0",
        CI: "true",
      },
    });

    let stdout = "";
    let stderr = "";

    const handleAbort = () => {
      if (!child.killed) {
        child.kill("SIGTERM");
      }
    };

    if (options?.signal) {
      if (options.signal.aborted) {
        handleAbort();
      } else {
        options.signal.addEventListener("abort", handleAbort, { once: true });
      }
    }

    child.stdout.on("data", (buf: Buffer) => {
      const text = buf.toString("utf-8");
      stdout += text;
      options?.onChunk?.({ stream: "stdout", text });
    });

    child.stderr.on("data", (buf: Buffer) => {
      const text = buf.toString("utf-8");
      stderr += text;
      options?.onChunk?.({ stream: "stderr", text });
    });

    child.on("error", (err) => {
      options?.signal?.removeEventListener("abort", handleAbort);
      reject(err);
    });

    child.on("close", (code) => {
      options?.signal?.removeEventListener("abort", handleAbort);
      const exitCode = code ?? 1;
      resolve({
        step,
        command,
        args,
        exitCode,
        stdout,
        stderr,
        durationMs: Date.now() - startedAt,
        ok: exitCode === 0,
      });
    });
  });
}

/**
 * Async iterator variant of runProjectCommand for SSE streaming route handlers.
 */
export async function* streamProjectCommand(
  projectDir: string,
  step: ProjectCommandStep,
  signal?: AbortSignal,
): AsyncGenerator<
  | { type: "chunk"; stream: "stdout" | "stderr"; text: string }
  | { type: "done"; result: ProjectCommandResult }
> {
  const queue: Array<
    | { type: "chunk"; stream: "stdout" | "stderr"; text: string }
    | { type: "done"; result: ProjectCommandResult }
  > = [];
  let notify: (() => void) | null = null;
  let finished = false;
  let runError: unknown = null;

  const push = (item: (typeof queue)[number]) => {
    queue.push(item);
    if (notify) {
      const fn = notify;
      notify = null;
      fn();
    }
  };

  runProjectCommand(projectDir, step, {
    signal,
    onChunk: (chunk) => push({ type: "chunk", ...chunk }),
  })
    .then((result) => {
      finished = true;
      push({ type: "done", result });
    })
    .catch((err) => {
      runError = err;
      finished = true;
      if (notify) {
        const fn = notify;
        notify = null;
        fn();
      }
    });

  while (!finished || queue.length > 0) {
    if (queue.length === 0) {
      await new Promise<void>((resolve) => {
        notify = resolve;
      });
    }
    while (queue.length > 0) {
      yield queue.shift()!;
    }
  }

  if (runError) {
    throw runError;
  }
}
