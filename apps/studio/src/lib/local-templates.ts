import * as fs from "node:fs";
import * as path from "node:path";
import type { EmailTemplateSpecDocument } from "@mailshot/shared";

export interface LocalTemplateEntry {
  key: string;
  htmlPath?: string;
  textPath?: string;
  specPath?: string;
  hasHtml: boolean;
  hasSpec: boolean;
  updatedAt?: string;
}

export interface LocalTemplateFiles {
  html: string | null;
  text: string | null;
  spec: EmailTemplateSpecDocument | null;
}

const SAFE_SEGMENT = /^[a-zA-Z0-9._-]+$/;

/**
 * Resolve a relative path inside baseDir and verify it cannot escape baseDir.
 */
export function resolveInsideDir(baseDir: string, relPath: string): string | null {
  if (!relPath || relPath.includes("\0") || relPath.includes("\\")) {
    return null;
  }

  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, relPath);
  if (!resolvedTarget.startsWith(`${resolvedBase}${path.sep}`)) {
    return null;
  }

  return resolvedTarget;
}

/**
 * Decode, split, and validate a template key from URL path segments or a raw key string.
 * Rejects malformed percent-encoding, empty segments, traversal segments, backslashes, and null bytes.
 */
export function parseSafeTemplateKey(segments: string[] | string): string | null {
  const rawParts = typeof segments === "string" ? [segments] : segments;
  if (rawParts.length === 0) return null;

  const validatedSegments: string[] = [];

  for (const raw of rawParts) {
    let decoded: string;
    try {
      decoded = decodeURIComponent(raw);
    } catch {
      return null;
    }

    if (decoded.includes("\0") || decoded.includes("\\")) {
      return null;
    }

    const split = decoded.split("/");
    for (const part of split) {
      if (!part || part === "." || part === ".." || !SAFE_SEGMENT.test(part)) {
        return null;
      }
      validatedSegments.push(part);
    }
  }

  if (validatedSegments.length === 0) return null;

  const lastIdx = validatedSegments.length - 1;
  const strippedLast = validatedSegments[lastIdx]!.replace(/\.(html|txt|email\.json)$/i, "");
  if (
    !strippedLast ||
    strippedLast === "." ||
    strippedLast === ".." ||
    !SAFE_SEGMENT.test(strippedLast)
  ) {
    return null;
  }
  validatedSegments[lastIdx] = strippedLast;

  const syntheticBase = path.resolve("/template-root");
  if (!resolveInsideDir(syntheticBase, path.join(...validatedSegments))) {
    return null;
  }

  return validatedSegments.join("/");
}

/**
 * Split a validated template key into its sequence directory ID and template filename stem.
 */
export function splitSafeTemplateKey(
  templateKey: string,
): { seqId: string; name: string; normalizedKey: string } | null {
  const normalizedKey = parseSafeTemplateKey(templateKey);
  if (!normalizedKey) return null;

  const parts = normalizedKey.split("/");
  const seqId = parts.length > 1 ? parts[0]! : "broadcasts";
  const name = parts.length > 1 ? parts.slice(1).join("-") : parts[0]!;

  if (
    !SAFE_SEGMENT.test(seqId) ||
    seqId === "." ||
    seqId === ".." ||
    !SAFE_SEGMENT.test(name) ||
    name === "." ||
    name === ".."
  ) {
    return null;
  }

  return { seqId, name, normalizedKey };
}

/**
 * Read local .html, .txt, and .email.json files for a template key from a project directory.
 */
export function readLocalTemplateFiles(
  projectDir: string,
  templateKey: string,
): LocalTemplateFiles | null {
  const parts = splitSafeTemplateKey(templateKey);
  if (!parts) return null;

  const buildRoot = path.join(projectDir, "build");
  const sequencesRoot = path.join(projectDir, "sequences");

  const htmlPath = resolveInsideDir(
    buildRoot,
    path.join(parts.seqId, "templates", `${parts.name}.html`),
  );
  const textPath = resolveInsideDir(
    buildRoot,
    path.join(parts.seqId, "templates", `${parts.name}.txt`),
  );
  const buildSpecPath = resolveInsideDir(
    buildRoot,
    path.join(parts.seqId, "templates", `${parts.name}.email.json`),
  );
  const seqSpecPath = resolveInsideDir(
    sequencesRoot,
    path.join(parts.seqId, "specs", `${parts.name}.email.json`),
  );

  if (!htmlPath || !textPath || !buildSpecPath || !seqSpecPath) {
    return null;
  }

  const html = fs.existsSync(htmlPath) ? fs.readFileSync(htmlPath, "utf-8") : null;
  const text = fs.existsSync(textPath) ? fs.readFileSync(textPath, "utf-8") : null;

  let spec: EmailTemplateSpecDocument | null = null;
  const specFile = fs.existsSync(seqSpecPath)
    ? seqSpecPath
    : fs.existsSync(buildSpecPath)
      ? buildSpecPath
      : null;

  if (specFile) {
    try {
      spec = JSON.parse(fs.readFileSync(specFile, "utf-8")) as EmailTemplateSpecDocument;
    } catch {
      spec = null;
    }
  }

  if (html === null && text === null && spec === null) {
    return null;
  }

  return { html, text, spec };
}

/**
 * Discover all local templates under build/<group>/templates/ (including broadcasts and standalone folders).
 */
export function collectStandaloneLocalTemplates(projectDir: string): LocalTemplateEntry[] {
  const byKey = new Map<string, LocalTemplateEntry>();
  const ensure = (key: string): LocalTemplateEntry => {
    let entry = byKey.get(key);
    if (!entry) {
      entry = { key, hasHtml: false, hasSpec: false };
      byKey.set(key, entry);
    }
    return entry;
  };

  const buildRoot = path.join(projectDir, "build");
  if (fs.existsSync(buildRoot)) {
    for (const dirent of fs.readdirSync(buildRoot, { withFileTypes: true })) {
      if (!dirent.isDirectory()) continue;
      const templatesDir = resolveInsideDir(buildRoot, path.join(dirent.name, "templates"));
      if (!templatesDir || !fs.existsSync(templatesDir)) continue;

      for (const file of fs.readdirSync(templatesDir)) {
        const fullPath = resolveInsideDir(templatesDir, file);
        if (!fullPath) continue;
        const stat = fs.statSync(fullPath);
        if (!stat.isFile()) continue;

        if (file.endsWith(".html")) {
          const name = file.slice(0, -".html".length);
          const entry = ensure(`${dirent.name}/${name}`);
          entry.htmlPath = fullPath;
          entry.hasHtml = true;
          entry.updatedAt = stat.mtime.toISOString();
        } else if (file.endsWith(".txt")) {
          const name = file.slice(0, -".txt".length);
          const entry = ensure(`${dirent.name}/${name}`);
          entry.textPath = fullPath;
        } else if (file.endsWith(".email.json")) {
          const name = file.slice(0, -".email.json".length);
          const entry = ensure(`${dirent.name}/${name}`);
          entry.specPath = fullPath;
          entry.hasSpec = true;
          if (!entry.updatedAt) entry.updatedAt = stat.mtime.toISOString();
        }
      }
    }
  }

  return [...byKey.values()];
}
