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

function parseHostname(argv) {
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--hostname" || arg === "--host" || arg === "-H") {
      const next = argv[i + 1];
      if (next) return next;
    } else if (arg.startsWith("--hostname=")) {
      return arg.slice("--hostname=".length);
    } else if (arg.startsWith("--host=")) {
      return arg.slice("--host=".length);
    }
  }
  return process.env.MAILSHOT_STUDIO_HOST || "127.0.0.1";
}

function formatHostForUrl(host) {
  return host.includes(":") && !host.startsWith("[") ? `[${host}]` : host;
}

function hasProductionBuild(dir) {
  return fs.existsSync(path.join(dir, ".next", "BUILD_ID"));
}

const cliArgs = process.argv.slice(2);
const port = parsePort(cliArgs);
const hostname = parseHostname(cliArgs);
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
    `  URL:     http://${formatHostForUrl(hostname)}:${port}\n` +
    `  Host:    ${hostname}\n` +
    `  Project: ${projectDir}\n` +
    `  Server:  next ${nextCommand}\n\n`,
);

const child = spawn(
  process.execPath,
  [nextBin, nextCommand, "--port", String(port), "--hostname", hostname],
  {
    cwd: studioDir,
    stdio: "inherit",
    env: {
      ...process.env,
      PORT: String(port),
      MAILSHOT_STUDIO_HOST: hostname,
      MAILSHOT_PROJECT_DIR: projectDir,
      STUDIO_MODE: mode,
    },
  },
);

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
