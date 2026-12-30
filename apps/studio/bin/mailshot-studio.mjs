#!/usr/bin/env node
import { spawn } from "node:child_process";
import * as fs from "node:fs";
import { createRequire } from "node:module";
import * as path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const studioDir = path.resolve(__dirname, "..");

function parsePort(argv) {
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--port" || arg === "-p") {
      const next = argv[i + 1];
      if (next) return next;
    } else if (arg.startsWith("--port=")) {
      return arg.slice("--port=".length);
    }
  }
  return process.env.PORT || "3333";
}

function hasProductionBuild(dir) {
  return fs.existsSync(path.join(dir, ".next", "BUILD_ID"));
}

const port = parsePort(process.argv.slice(2));
const projectDir = process.env.MAILSHOT_PROJECT_DIR || process.cwd();
const mode = process.env.STUDIO_MODE || "local";
const nextCommand = hasProductionBuild(studioDir) ? "start" : "dev";

const require = createRequire(path.join(studioDir, "package.json"));
let nextBin;
try {
  nextBin = require.resolve("next/dist/bin/next");
} catch {
  process.stderr.write(
    "Mailshot Studio could not locate the Next.js binary. Run pnpm install first.\n",
  );
  process.exit(1);
}

process.stdout.write(
  `\nMailshot Studio (${mode})\n` +
    `  URL:     http://localhost:${port}\n` +
    `  Project: ${projectDir}\n` +
    `  Server:  next ${nextCommand}\n\n`,
);

const child = spawn(process.execPath, [nextBin, nextCommand, "--port", String(port)], {
  cwd: studioDir,
  stdio: "inherit",
  env: {
    ...process.env,
    PORT: String(port),
    MAILSHOT_PROJECT_DIR: projectDir,
    STUDIO_MODE: mode,
  },
});

const forwardSignal = (signal) => {
  if (!child.killed) {
    child.kill(signal);
  }
};

process.on("SIGINT", () => forwardSignal("SIGINT"));
process.on("SIGTERM", () => forwardSignal("SIGTERM"));

child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 0);
});
