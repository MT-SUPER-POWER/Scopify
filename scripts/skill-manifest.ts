import { randomUUID } from "node:crypto";
import { lstatSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";

export const DEFAULT_MANIFEST_FILE = ".agents/skills.json";
export const DEFAULT_MANIFEST_SOURCE = "skills";

export type SkillManifestEntry = {
  path: string;
  include_only?: string[];
  exclude?: string[];
  [key: string]: unknown;
};

export type SkillManifest = {
  inherits?: unknown[];
  entries?: SkillManifestEntry[];
  [key: string]: unknown;
};

export type ManifestLinkPlan = {
  manifestPath: string;
  sourcePath: string;
  added: string[];
  alreadyIncluded: string[];
  nextIncluded: string[];
  hadUnscopedEntry: boolean;
};

export type ManifestUnlinkPlan = {
  manifestPath: string;
  sourcePath: string;
  removed: string[];
  nextIncluded: string[];
};

function normalizeManifestPath(value: string) {
  return value.trim().replaceAll("\\", "/").replace(/\/+$/, "").replace(/^\.\//, "");
}

function sortedUnique(items: readonly string[]) {
  return [...new Set(items)].sort();
}

function ensureSafeParentDirectory(root: string, filePath: string) {
  const relDir = relative(root, dirname(filePath));
  if (!relDir || relDir === ".") return;
  let current = root;
  for (const part of relDir.split(/[/\\]/)) {
    if (!part) continue;
    current = join(current, part);
    const entry = lstatSync(current, { throwIfNoEntry: false });
    if (entry) {
      if (!entry.isDirectory()) {
        throw new Error(`${relative(root, current)} 必须是普通目录。`);
      }
      continue;
    }
    try {
      mkdirSync(current);
    } catch (error) {
      const check = lstatSync(current, { throwIfNoEntry: false });
      if (!check?.isDirectory()) throw error;
    }
  }
}

function isMatchingEntry(entry: SkillManifestEntry, sourcePath: string) {
  return (
    typeof entry.path === "string" &&
    normalizeManifestPath(entry.path) === normalizeManifestPath(sourcePath)
  );
}

/** Read and validate an Antigravity skills.json manifest file if present. */
export function readSkillManifest(
  root: string,
  manifestRelPath = DEFAULT_MANIFEST_FILE,
): SkillManifest | undefined {
  const fullPath = join(root, manifestRelPath);
  const entry = lstatSync(fullPath, { throwIfNoEntry: false });
  if (!entry) return undefined;
  if (!entry.isFile()) {
    throw new Error(`${manifestRelPath} 必须是普通文件。`);
  }
  const parsed: unknown = JSON.parse(readFileSync(fullPath, "utf8"));
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error(`${manifestRelPath} 必须是 JSON 对象。`);
  }
  const manifest = parsed as SkillManifest;
  if (manifest.entries !== undefined && !Array.isArray(manifest.entries)) {
    throw new Error(`${manifestRelPath} 的 entries 必须是数组。`);
  }
  return manifest;
}

/** Return the sorted list of skills included for the given source directory. */
export function getManifestIncludedSkills(
  root: string,
  manifestRelPath = DEFAULT_MANIFEST_FILE,
  sourcePath = DEFAULT_MANIFEST_SOURCE,
): string[] {
  const manifest = readSkillManifest(root, manifestRelPath);
  const match = manifest?.entries?.find((entry) => isMatchingEntry(entry, sourcePath));
  if (!match || !Array.isArray(match.include_only)) return [];
  return sortedUnique(
    match.include_only.filter((item): item is string => typeof item === "string"),
  );
}

/** Check whether the manifest contains an unscoped entry for sourcePath (missing include_only). */
export function hasUnscopedManifestEntry(
  root: string,
  manifestRelPath = DEFAULT_MANIFEST_FILE,
  sourcePath = DEFAULT_MANIFEST_SOURCE,
) {
  const manifest = readSkillManifest(root, manifestRelPath);
  const match = manifest?.entries?.find((entry) => isMatchingEntry(entry, sourcePath));
  return Boolean(match && !Array.isArray(match.include_only));
}

/** Plan adding selected skill names into Antigravity's include_only allowlist. */
export function planManifestLink(
  root: string,
  names: readonly string[],
  manifestRelPath = DEFAULT_MANIFEST_FILE,
  sourcePath = DEFAULT_MANIFEST_SOURCE,
): ManifestLinkPlan {
  const current = getManifestIncludedSkills(root, manifestRelPath, sourcePath);
  const currentSet = new Set(current);
  const added: string[] = [];
  const alreadyIncluded: string[] = [];

  for (const name of names) {
    if (currentSet.has(name)) {
      alreadyIncluded.push(name);
    } else {
      added.push(name);
    }
  }

  return {
    manifestPath: manifestRelPath,
    sourcePath,
    added: sortedUnique(added),
    alreadyIncluded: sortedUnique(alreadyIncluded),
    nextIncluded: sortedUnique([...current, ...added]),
    hadUnscopedEntry: hasUnscopedManifestEntry(root, manifestRelPath, sourcePath),
  };
}

/** Plan removing selected skill names from Antigravity's include_only allowlist. */
export function planManifestUnlink(
  root: string,
  names: readonly string[],
  manifestRelPath = DEFAULT_MANIFEST_FILE,
  sourcePath = DEFAULT_MANIFEST_SOURCE,
): ManifestUnlinkPlan {
  const current = getManifestIncludedSkills(root, manifestRelPath, sourcePath);
  const removeSet = new Set(names);
  const removed = current.filter((name) => removeSet.has(name));
  const nextIncluded = current.filter((name) => !removeSet.has(name));

  return {
    manifestPath: manifestRelPath,
    sourcePath,
    removed,
    nextIncluded,
  };
}

/** Persist the updated include_only list while preserving unrelated manifest settings. */
export function writeManifestSkills(
  root: string,
  nextIncluded: readonly string[],
  manifestRelPath = DEFAULT_MANIFEST_FILE,
  sourcePath = DEFAULT_MANIFEST_SOURCE,
) {
  const fullPath = join(root, manifestRelPath);
  const existing = readSkillManifest(root, manifestRelPath) ?? {};
  const existingEntries = Array.isArray(existing.entries) ? existing.entries : [];
  const matchedEntry = existingEntries.find((entry) => isMatchingEntry(entry, sourcePath));
  const otherEntries = existingEntries.filter((entry) => !isMatchingEntry(entry, sourcePath));

  const normalizedNext = sortedUnique(nextIncluded);
  const nextEntries = [...otherEntries];
  if (normalizedNext.length > 0) {
    nextEntries.push({
      ...(matchedEntry ?? {}),
      path: normalizeManifestPath(sourcePath),
      include_only: normalizedNext,
    });
  }

  const nextManifest: SkillManifest = { ...existing };
  if (nextEntries.length > 0) {
    nextManifest.entries = nextEntries;
  } else {
    delete nextManifest.entries;
  }

  if (Array.isArray(nextManifest.inherits) && nextManifest.inherits.length === 0) {
    delete nextManifest.inherits;
  }

  if (Object.keys(nextManifest).length === 0) {
    if (lstatSync(fullPath, { throwIfNoEntry: false })) {
      unlinkSync(fullPath);
    }
    return;
  }

  ensureSafeParentDirectory(root, fullPath);
  const stagedPath = join(dirname(fullPath), `.skills.json.${randomUUID()}.tmp`);
  writeFileSync(stagedPath, `${JSON.stringify(nextManifest, null, 2)}\n`, { flag: "wx" });
  try {
    renameSync(stagedPath, fullPath);
  } finally {
    if (lstatSync(stagedPath, { throwIfNoEntry: false })) {
      unlinkSync(stagedPath);
    }
  }
}
