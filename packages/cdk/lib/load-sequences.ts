import * as fs from "node:fs";
import * as path from "node:path";
import { durationToSeconds, type SequenceDefinition, type SequenceStep } from "@mailshot/shared";

/**
 * Scans sequences/*\/sequence.config.ts and loads each definition.
 * Works because CDK is invoked via tsx which registers the TS loader.
 */
export function loadSequenceConfigs(sequencesDir?: string): SequenceDefinition[] {
  const dir = sequencesDir ?? path.resolve(process.cwd(), "sequences");

  if (!fs.existsSync(dir)) {
    return [];
  }

  const definitions: SequenceDefinition[] = [];

  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;

    const configPath = path.join(dir, entry.name, "sequence.config.ts");
    if (!fs.existsSync(configPath)) continue;

    const mod = require(configPath);
    const def: SequenceDefinition = mod.default ?? mod.sequence;

    validateSequenceDefinition(def, configPath);
    definitions.push(def);
  }

  return definitions;
}

/**
 * Validates a sequence definition and all nested steps.
 */
export function validateSequenceDefinition(def: SequenceDefinition, configPath: string): void {
  if (!def) {
    throw new Error(`${configPath}: must export a default or named 'sequence' export`);
  }
  if (!def.id) {
    throw new Error(`${configPath}: missing 'id'`);
  }
  if (!def.trigger?.detailType) {
    throw new Error(`${configPath}: missing 'trigger.detailType'`);
  }
  if (!Array.isArray(def.steps)) {
    throw new Error(`${configPath}: missing 'steps' array`);
  }
  if (
    typeof def.timeoutMinutes !== "number" ||
    !Number.isFinite(def.timeoutMinutes) ||
    def.timeoutMinutes <= 0
  ) {
    throw new Error(`${configPath}: 'timeoutMinutes' must be a positive number`);
  }
  if (!def.sender?.fromEmail) {
    throw new Error(`${configPath}: missing 'sender.fromEmail'`);
  }
  if (!def.sender?.fromName) {
    throw new Error(`${configPath}: missing 'sender.fromName'`);
  }
  if (def.sender.captureReplies && !def.sender.replyToEmail) {
    throw new Error(`${configPath}: 'sender.captureReplies' requires 'sender.replyToEmail'`);
  }

  validateSteps(def.steps, configPath);
}

function validateSteps(steps: SequenceStep[], configPath: string): void {
  for (const step of steps) {
    switch (step.type) {
      case "send": {
        const variants = step.variants;
        const hasVariants = variants !== undefined;
        const hasDirect = Boolean(step.templateKey) || Boolean(step.subject);
        if (hasVariants && hasDirect) {
          throw new Error(
            `${configPath}: send step cannot have both 'templateKey'/'subject' and 'variants'`,
          );
        }
        if (hasVariants) {
          if (!Array.isArray(variants) || variants.length < 2) {
            throw new Error(`${configPath}: 'variants' must have at least 2 entries`);
          }
          for (const v of variants) {
            if (!v.templateKey || !v.subject) {
              throw new Error(`${configPath}: each variant must have 'templateKey' and 'subject'`);
            }
          }
        } else if (!step.templateKey || !step.subject) {
          throw new Error(
            `${configPath}: send step must have either 'templateKey'+'subject' or 'variants'`,
          );
        }
        break;
      }

      case "wait": {
        for (const [unit, value] of [
          ["days", step.days],
          ["hours", step.hours],
          ["minutes", step.minutes],
        ] as const) {
          if (
            value !== undefined &&
            (typeof value !== "number" || !Number.isFinite(value) || value < 0)
          ) {
            throw new Error(`${configPath}: wait step '${unit}' must be a non-negative number`);
          }
        }
        if (durationToSeconds(step) <= 0) {
          throw new Error(`${configPath}: wait step must have a positive duration`);
        }
        break;
      }

      case "condition": {
        switch (step.check) {
          case "subscriber_field_exists":
            if (!step.field) {
              throw new Error(`${configPath}: condition '${step.check}' requires 'field'`);
            }
            break;
          case "subscriber_field_equals":
            if (!step.field) {
              throw new Error(`${configPath}: condition '${step.check}' requires 'field'`);
            }
            if (typeof step.value !== "string" || step.value.length === 0) {
              throw new Error(`${configPath}: condition '${step.check}' requires 'value'`);
            }
            break;
          case "has_been_sent":
            if (!step.templateKey) {
              throw new Error(`${configPath}: condition '${step.check}' requires 'templateKey'`);
            }
            break;
          default: {
            const _exhaustive: never = step;
            throw new Error(
              `${configPath}: unknown condition check '${String((_exhaustive as { check?: unknown }).check)}'`,
            );
          }
        }
        if (!Array.isArray(step.then)) {
          throw new Error(`${configPath}: condition step requires a 'then' steps array`);
        }
        validateSteps(step.then, configPath);
        if (step.else !== undefined) {
          if (!Array.isArray(step.else)) {
            throw new Error(`${configPath}: condition step 'else' must be an array`);
          }
          validateSteps(step.else, configPath);
        }
        break;
      }

      case "choice": {
        if (!step.field) {
          throw new Error(`${configPath}: choice step requires a non-empty 'field'`);
        }
        if (!Array.isArray(step.branches) || step.branches.length === 0) {
          throw new Error(`${configPath}: choice step requires at least one branch`);
        }
        for (const branch of step.branches) {
          if (typeof branch.value !== "string" || branch.value.length === 0) {
            throw new Error(`${configPath}: choice branch requires a non-empty 'value'`);
          }
          if (!Array.isArray(branch.steps)) {
            throw new Error(`${configPath}: choice branch requires a 'steps' array`);
          }
          validateSteps(branch.steps, configPath);
        }
        if (step.default !== undefined) {
          if (!Array.isArray(step.default)) {
            throw new Error(`${configPath}: choice step 'default' must be an array`);
          }
          validateSteps(step.default, configPath);
        }
        break;
      }

      default: {
        const _exhaustive: never = step;
        throw new Error(
          `${configPath}: unknown step type '${String((_exhaustive as { type?: unknown }).type)}'`,
        );
      }
    }
  }
}
