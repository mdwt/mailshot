import { spawn } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import * as vm from "node:vm";
import * as esbuild from "esbuild";
import {
  formatEnvValue,
  isValidEnvKey,
  parseEnvContent,
  type EmailTemplateSpecDocument,
  type SequenceDefinition,
} from "@mailshot/shared";
import {
  resolveInsideDir,
  splitSafeTemplateKey,
  type LocalTemplateEntry,
} from "@/lib/local-templates";
import { generateCanonicalSequenceSource } from "@/lib/sequence-serializer";

export { generateCanonicalSequenceSource };
export type { LocalTemplateEntry };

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

/**
 * Write a SequenceDefinition to sequences/<dir>/sequence.config.ts.
 */
export function saveLocalSequence(
  projectDir: string,
  dir: string,
  def: SequenceDefinition,
): { configPath: string; source: string } {
  const safeDir = assertSafeSegment(dir, "sequence directory");
  const sequencesRoot = path.join(projectDir, "sequences");
  const targetDir = resolveInsideDir(sequencesRoot, safeDir);
  if (!targetDir) {
    throw new Error(`Invalid sequence directory: "${dir}"`);
  }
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
  const parsed = splitSafeTemplateKey(templateKey);
  if (!parsed) {
    throw new Error(`Invalid template key: "${templateKey}"`);
  }

  const buildRoot = path.join(projectDir, "build");
  const buildDir = resolveInsideDir(buildRoot, path.join(parsed.seqId, "templates"));
  if (!buildDir) {
    throw new Error(`Invalid template path for key: "${templateKey}"`);
  }
  fs.mkdirSync(buildDir, { recursive: true });

  const htmlPath = resolveInsideDir(buildDir, `${parsed.name}.html`);
  if (!htmlPath) {
    throw new Error(`Invalid template filename: "${parsed.name}"`);
  }
  fs.writeFileSync(htmlPath, html, "utf-8");

  let textPath: string | undefined;
  if (typeof text === "string") {
    const resolvedText = resolveInsideDir(buildDir, `${parsed.name}.txt`);
    if (!resolvedText) {
      throw new Error(`Invalid template filename: "${parsed.name}"`);
    }
    textPath = resolvedText;
    fs.writeFileSync(textPath, text, "utf-8");
  }

  let specPath: string | undefined;
  if (spec) {
    const serialized = `${JSON.stringify(spec, null, 2)}\n`;
    const buildSpecPath = resolveInsideDir(buildDir, `${parsed.name}.email.json`);
    if (!buildSpecPath) {
      throw new Error(`Invalid template filename: "${parsed.name}"`);
    }
    fs.writeFileSync(buildSpecPath, serialized, "utf-8");

    const sequencesRoot = path.join(projectDir, "sequences");
    const seqSpecsDir = resolveInsideDir(sequencesRoot, path.join(parsed.seqId, "specs"));
    if (!seqSpecsDir) {
      throw new Error(`Invalid sequence specs path for key: "${templateKey}"`);
    }
    fs.mkdirSync(seqSpecsDir, { recursive: true });
    const resolvedSpec = resolveInsideDir(seqSpecsDir, `${parsed.name}.email.json`);
    if (!resolvedSpec) {
      throw new Error(`Invalid template filename: "${parsed.name}"`);
    }
    specPath = resolvedSpec;
    fs.writeFileSync(specPath, serialized, "utf-8");
  }

  return { htmlPath, textPath, specPath };
}

/**
 * Read key-value pairs from the project's .env file.
 */
export function readProjectEnv(projectDir: string): Record<string, string> {
  const envPath = path.join(projectDir, ".env");
  if (!fs.existsSync(envPath)) {
    return {};
  }
  return parseEnvContent(fs.readFileSync(envPath, "utf-8"));
}

/**
 * Update keys in <projectDir>/.env while preserving comments, blank lines,
 * and existing key ordering. Pass null to remove a key.
 */
export function writeProjectEnv(
  projectDir: string,
  updates: Record<string, string | null | undefined>,
): Record<string, string> {
  for (const key of Object.keys(updates)) {
    if (!isValidEnvKey(key)) {
      throw new Error(`Invalid environment variable key: "${key}"`);
    }
  }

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
    default: {
      const _exhaustive: never = step;
      throw new Error(`Unsupported project command step: ${String(_exhaustive)}`);
    }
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
