import * as path from "node:path";
import { findEnvFile, loadAdminConfigFromEnv, type MailshotAdminConfig } from "@mailshot/sdk/admin";

export type { MailshotAdminConfig };
export type McpConfig = MailshotAdminConfig;

export function resolveConfig(): MailshotAdminConfig {
  const envPath = findEnvFile(process.cwd()) ?? findEnvFile(__dirname);
  return loadAdminConfigFromEnv(envPath ? { projectDir: path.dirname(envPath) } : undefined);
}
