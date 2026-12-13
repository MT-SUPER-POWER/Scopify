import { createHash, randomUUID } from "node:crypto";
import {
  cpSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";

export const LOCKFILE_NAME = "skills-lock.json";

export type ExternalSkillSourceType = "github" | "npm";

export type LockedSkillEntry = {
  source: string;
  sourceType: ExternalSkillSourceType;
  skillPath: string;
  computedHash: string;
  version?: string;
  [key: string]: unknown;
};

export type SkillsLockFile = {
  version: number;
  skills: Record<string, LockedSkillEntry>;
};

export type DiscoveredSkill = {
  name: string;
  description: string;
  skillPath: string;
  directory: string;
};

export type DiscoveredNpmPackage = {
  packageName: string;
  version: string;
  skills: DiscoveredSkill[];
};

export type ExternalSkillState =
  | "missing"
  | "up-to-date"
  | "customized-up-to-date"
  | "update-available"
  | "conflict"
  | "source-error";

export type ExternalSkillCheckResult = {
  name: string;
  lock: LockedSkillEntry;
  state: ExternalSkillState;
  localExists: boolean;
  customized: boolean;
  localHash?: string;
  upstreamHash?: string;
  upstreamVersion?: string;
  error?: string;
};

const SKIP_COPY_NAMES = new Set([".git", "node_modules", ".DS_Store"]);

function toPosixPath(value: string) {
  return value.replaceAll("\\", "/");
}

/** Validate a skill directory name so external imports cannot traverse outside skills/. */
export function isValidSkillName(name: string) {
  return (
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name) &&
    name.length <= 64 &&
    !/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/.test(name)
  );
}

/** Compute the canonical sha256 hash of a skill directory (matching skills-lock.json). */
export function computeSkillDirectoryHash(directory: string): string {
  const files: string[] = [];

  function walk(current: string) {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      if (SKIP_COPY_NAMES.has(entry.name)) continue;
      const fullPath = join(current, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile()) {
        files.push(toPosixPath(relative(directory, fullPath)));
      }
    }
  }

  walk(directory);
  files.sort();

  const hash = createHash("sha256");
  for (const relPath of files) {
    hash.update(relPath);
    hash.update(readFileSync(join(directory, relPath)));
  }
  return hash.digest("hex");
}

/** Parse basic name and description fields from SKILL.md YAML frontmatter. */
export function parseSkillFrontmatter(skillMdPath: string): {
  name?: string;
  description?: string;
} {
  const content = readFileSync(skillMdPath, "utf8");
  const match = /^---\r?\n([\s\S]*?)\r?\n---/.exec(content);
  if (!match) return {};
  const lines = match[1].split(/\r?\n/);

  let name: string | undefined;
  let description: string | undefined;
  let collectingDescription = false;
  const descLines: string[] = [];

  for (const line of lines) {
    if (collectingDescription) {
      if (/^[ \t]+\S/.test(line)) {
        descLines.push(line.trim());
        continue;
      }
      collectingDescription = false;
      description = descLines.join(" ").trim();
    }

    const nameMatch = /^name:\s*(.+)$/.exec(line);
    if (nameMatch) {
      name = stripYamlQuotes(nameMatch[1].trim());
      continue;
    }

    const descMatch = /^description:\s*(.*)$/.exec(line);
    if (descMatch) {
      const value = descMatch[1].trim();
      if (value === ">-" || value === ">" || value === "|-" || value === "|") {
        collectingDescription = true;
        descLines.length = 0;
      } else {
        description = stripYamlQuotes(value);
      }
    }
  }

  if (collectingDescription && descLines.length > 0) {
    description = descLines.join(" ").trim();
  }

  return { name, description };
}

function stripYamlQuotes(value: string) {
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    return value.slice(1, -1);
  }
  return value;
}

/** Read skills-lock.json, returning an empty v1 structure if absent. */
export function readSkillsLock(root: string): SkillsLockFile {
  const lockPath = join(root, LOCKFILE_NAME);
  const entry = lstatSync(lockPath, { throwIfNoEntry: false });
  if (!entry) return { version: 1, skills: {} };
  if (!entry.isFile()) {
    throw new Error(`${LOCKFILE_NAME} 必须是普通文件。`);
  }
  const parsed: unknown = JSON.parse(readFileSync(lockPath, "utf8"));
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error(`${LOCKFILE_NAME} 格式无效。`);
  }
  const record = parsed as Record<string, unknown>;
  const rawSkills = record.skills;
  if (
    rawSkills !== undefined &&
    (!rawSkills || typeof rawSkills !== "object" || Array.isArray(rawSkills))
  ) {
    throw new Error(`${LOCKFILE_NAME} 中的 skills 必须是对象。`);
  }
  const skills: Record<string, LockedSkillEntry> = {};
  for (const [name, value] of Object.entries(rawSkills ?? {})) {
    if (!isValidSkillName(name) || !value || typeof value !== "object") {
      throw new Error(`${LOCKFILE_NAME} 中的 Skill 条目无效：${name}`);
    }
    const item = value as Partial<LockedSkillEntry>;
    if (
      (item.sourceType !== "github" && item.sourceType !== "npm") ||
      typeof item.source !== "string" ||
      typeof item.computedHash !== "string" ||
      typeof item.skillPath !== "string" ||
      !item.skillPath.endsWith("SKILL.md") ||
      item.skillPath
        .split("/")
        .some((part) => !part || part === "." || part === ".." || /[\\:]/.test(part))
    ) {
      throw new Error(`${LOCKFILE_NAME} 中的 Skill 来源或路径无效：${name}`);
    }
    if (item.sourceType === "npm" && !/^(?:@[\w.-]+\/)?[\w-][\w.-]*$/.test(item.source)) {
      throw new Error(`${LOCKFILE_NAME} 中的 npm 包名无效：${name}`);
    }
    skills[name] = {
      ...item,
      source: item.source,
      sourceType: item.sourceType,
      skillPath: item.skillPath,
      computedHash: item.computedHash,
    };
  }
  return { version: typeof record.version === "number" ? record.version : 1, skills };
}

/** Write skills-lock.json atomically with sorted skill keys. */
export function writeSkillsLock(root: string, lock: SkillsLockFile) {
  const lockPath = join(root, LOCKFILE_NAME);
  const sortedSkills: Record<string, LockedSkillEntry> = {};
  for (const key of Object.keys(lock.skills).sort()) {
    sortedSkills[key] = lock.skills[key];
  }
  const payload: SkillsLockFile = {
    version: lock.version || 1,
    skills: sortedSkills,
  };
  const stagedPath = join(root, `${LOCKFILE_NAME}.${randomUUID()}.tmp`);
  writeFileSync(stagedPath, `${JSON.stringify(payload, null, 2)}\n`, { flag: "wx" });
  try {
    renameSync(stagedPath, lockPath);
  } finally {
    if (lstatSync(stagedPath, { throwIfNoEntry: false })) {
      rmSync(stagedPath, { force: true });
    }
  }
}

/** Normalize user-supplied GitHub repo source (owner/repo or URL) into canonical source & clone URL. */
export function normalizeGitHubSource(input: string): { source: string; cloneUrl: string } {
  const trimmed = input.trim().replace(/\/+$/, "");
  if (/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(trimmed)) {
    const clean = trimmed.replace(/\.git$/, "");
    return { source: clean, cloneUrl: `https://github.com/${clean}.git` };
  }
  const httpsMatch = /^https:\/\/github\.com\/([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+?)(?:\.git)?$/.exec(
    trimmed,
  );
  if (httpsMatch) {
    return { source: httpsMatch[1], cloneUrl: `https://github.com/${httpsMatch[1]}.git` };
  }
  const sshMatch = /^git@github\.com:([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+?)(?:\.git)?$/.exec(trimmed);
  if (sshMatch) {
    return { source: sshMatch[1], cloneUrl: trimmed };
  }
  throw new Error(`不支持的 GitHub 仓库格式：${input}（示例：mattpocock/skills）`);
}

function cloneGitHubRepo(source: string): { repoDir: string; cleanup: () => void } {
  const { cloneUrl } = normalizeGitHubSource(source);
  const tempRoot = mkdtempSync(join(tmpdir(), "scopify-skill-src-"));
  const repoDir = join(tempRoot, "repo");
  const result = Bun.spawnSync(
    [
      "git",
      "clone",
      "-c",
      "core.autocrlf=false",
      "-c",
      "core.eol=lf",
      "--depth",
      "1",
      "--single-branch",
      cloneUrl,
      repoDir,
    ],
    {
      stdout: "pipe",
      stderr: "pipe",
    },
  );
  if (result.exitCode !== 0) {
    rmSync(tempRoot, { recursive: true, force: true });
    const stderr = result.stderr.toString("utf8").trim();
    throw new Error(`拉取 ${source} 失败：${stderr || `git exit ${result.exitCode}`}`);
  }
  return {
    repoDir,
    cleanup: () => rmSync(tempRoot, { recursive: true, force: true }),
  };
}

/** Discover all skills (directories containing SKILL.md) inside a directory tree. */
export function discoverSkillsInDirectory(baseDir: string): DiscoveredSkill[] {
  const results: DiscoveredSkill[] = [];
  const seenNames = new Set<string>();

  function walk(current: string, depth: number) {
    if (depth > 6) return;
    const skillMd = join(current, "SKILL.md");
    const skillStat = lstatSync(skillMd, { throwIfNoEntry: false });
    if (skillStat?.isFile() && current !== baseDir) {
      const meta = parseSkillFrontmatter(skillMd);
      const fallbackName = current.split(/[/\\]/).at(-1) ?? "";
      const name = meta.name && isValidSkillName(meta.name) ? meta.name : fallbackName;
      if (isValidSkillName(name) && !seenNames.has(name)) {
        seenNames.add(name);
        results.push({
          name,
          description: meta.description ?? "",
          skillPath: toPosixPath(relative(baseDir, skillMd)),
          directory: current,
        });
      }
      return;
    }

    for (const entry of readdirSync(current, { withFileTypes: true })) {
      if (SKIP_COPY_NAMES.has(entry.name) || entry.name.startsWith(".")) continue;
      if (entry.isDirectory()) {
        walk(join(current, entry.name), depth + 1);
      }
    }
  }

  walk(baseDir, 0);
  return results.sort((a, b) => a.name.localeCompare(b.name));
}

function readPackageSkillsFromDir(pkgDir: string): DiscoveredNpmPackage | undefined {
  const pkgJsonPath = join(pkgDir, "package.json");
  if (!lstatSync(pkgJsonPath, { throwIfNoEntry: false })?.isFile()) return undefined;
  const pkg = JSON.parse(readFileSync(pkgJsonPath, "utf8")) as {
    name?: unknown;
    version?: unknown;
  };
  if (typeof pkg.name !== "string" || typeof pkg.version !== "string") return undefined;

  const skillsDir = join(pkgDir, "skills");
  try {
    if (!statSync(skillsDir).isDirectory()) return undefined;
  } catch {
    return undefined;
  }

  const skills = discoverSkillsInDirectory(pkgDir);
  if (!skills.length) return undefined;
  return { packageName: pkg.name, version: pkg.version, skills };
}

/** Discover installed npm packages in node_modules that bundle a skills/ directory. */
export function discoverNpmPackagesWithSkills(root: string): DiscoveredNpmPackage[] {
  const nodeModules = join(root, "node_modules");
  if (!lstatSync(nodeModules, { throwIfNoEntry: false })?.isDirectory()) return [];

  const packages: DiscoveredNpmPackage[] = [];
  for (const entry of readdirSync(nodeModules, { withFileTypes: true })) {
    if (entry.name.startsWith(".")) continue;
    const fullPath = join(nodeModules, entry.name);
    if (entry.name.startsWith("@")) {
      let scopedEntries: string[] = [];
      try {
        scopedEntries = readdirSync(fullPath);
      } catch {
        continue;
      }
      for (const scopedName of scopedEntries) {
        const found = readPackageSkillsFromDir(join(fullPath, scopedName));
        if (found) packages.push(found);
      }
    } else {
      const found = readPackageSkillsFromDir(fullPath);
      if (found) packages.push(found);
    }
  }

  return packages.sort((a, b) => a.packageName.localeCompare(b.packageName));
}

/** Copy a skill directory into destination safely via a temporary sibling directory. */
export function installSkillDirectory(sourceDir: string, destinationDir: string) {
  const parent = dirname(destinationDir);
  mkdirSync(parent, { recursive: true });
  const stagedDir = join(parent, `.skill-stage-${randomUUID()}`);
  const backupDir = join(parent, `.skill-backup-${randomUUID()}`);
  const hadExisting = Boolean(lstatSync(destinationDir, { throwIfNoEntry: false }));
  try {
    // Keep the copied tree consistent with computeSkillDirectoryHash, which skips links.
    cpSync(sourceDir, stagedDir, {
      recursive: true,
      filter: (src) =>
        !SKIP_COPY_NAMES.has(src.split(/[/\\]/).at(-1) ?? "") && !lstatSync(src).isSymbolicLink(),
    });
    if (hadExisting) renameSync(destinationDir, backupDir);
    renameSync(stagedDir, destinationDir);
    if (hadExisting) rmSync(backupDir, { recursive: true, force: true });
  } catch (error) {
    if (hadExisting && !lstatSync(destinationDir, { throwIfNoEntry: false })) {
      renameSync(backupDir, destinationDir);
    }
    throw error;
  } finally {
    if (lstatSync(stagedDir, { throwIfNoEntry: false })) {
      rmSync(stagedDir, { recursive: true, force: true });
    }
  }
}

function resolveSourceSkillDir(sourceRoot: string, name: string, skillPath: string) {
  const relDir = toPosixPath(dirname(skillPath));
  let candidate = sourceRoot;
  if (relDir !== ".") {
    for (const part of relDir.split("/")) {
      candidate = join(candidate, part);
      if (lstatSync(candidate, { throwIfNoEntry: false })?.isSymbolicLink()) {
        throw new Error(`Skill 路径不能经过符号链接：${skillPath}`);
      }
    }
  }
  const skillMd = join(candidate, "SKILL.md");
  if (lstatSync(skillMd, { throwIfNoEntry: false })?.isFile()) {
    return { dir: candidate, resolvedSkillPath: skillPath };
  }
  const relocated = discoverSkillsInDirectory(sourceRoot).find((item) => item.name === name);
  if (relocated) {
    return { dir: relocated.directory, resolvedSkillPath: relocated.skillPath };
  }
  throw new Error(`上游缺少 ${skillPath}`);
}

/** Compare local skills/ against skills-lock.json and optionally against upstream sources. */
export function checkExternalSkills(
  root: string,
  options: { fetchUpstream?: boolean } = {},
): ExternalSkillCheckResult[] {
  const lock = readSkillsLock(root);
  const skillsRoot = join(root, "skills");
  const entries = Object.entries(lock.skills).sort(([a], [b]) => a.localeCompare(b));

  const upstreamSnapshots = new Map<
    string,
    { dir?: string; version?: string; error?: string; cleanup?: () => void }
  >();

  try {
    if (options.fetchUpstream) {
      const githubSources = new Set(
        entries.filter(([, item]) => item.sourceType === "github").map(([, item]) => item.source),
      );
      for (const source of githubSources) {
        try {
          const cloned = cloneGitHubRepo(source);
          upstreamSnapshots.set(`github:${source}`, {
            dir: cloned.repoDir,
            cleanup: cloned.cleanup,
          });
        } catch (error) {
          upstreamSnapshots.set(`github:${source}`, {
            error: error instanceof Error ? error.message : String(error),
          });
        }
      }

      const npmSources = new Set(
        entries.filter(([, item]) => item.sourceType === "npm").map(([, item]) => item.source),
      );
      for (const pkgName of npmSources) {
        const pkgDir = join(root, "node_modules", ...pkgName.split("/"));
        const pkgJson = join(pkgDir, "package.json");
        if (!lstatSync(pkgJson, { throwIfNoEntry: false })?.isFile()) {
          upstreamSnapshots.set(`npm:${pkgName}`, {
            error: `node_modules 中未找到 ${pkgName}`,
          });
          continue;
        }
        const parsed = JSON.parse(readFileSync(pkgJson, "utf8")) as { version?: unknown };
        upstreamSnapshots.set(`npm:${pkgName}`, {
          dir: pkgDir,
          version: typeof parsed.version === "string" ? parsed.version : undefined,
        });
      }
    }

    return entries.map(([name, item]): ExternalSkillCheckResult => {
      const localDir = join(skillsRoot, name);
      const localExists = Boolean(
        lstatSync(join(localDir, "SKILL.md"), { throwIfNoEntry: false })?.isFile(),
      );
      const localHash = localExists ? computeSkillDirectoryHash(localDir) : undefined;
      const customized = Boolean(localHash && localHash !== item.computedHash);

      if (!options.fetchUpstream) {
        return {
          name,
          lock: item,
          state: localExists ? (customized ? "customized-up-to-date" : "up-to-date") : "missing",
          localExists,
          customized,
          localHash,
        };
      }

      const key = `${item.sourceType}:${item.source}`;
      const snapshot = upstreamSnapshots.get(key);
      if (!snapshot || snapshot.error || !snapshot.dir) {
        return {
          name,
          lock: item,
          state: "source-error",
          localExists,
          customized,
          localHash,
          error: snapshot?.error ?? "无法定位上游源",
        };
      }

      try {
        const resolved = resolveSourceSkillDir(snapshot.dir, name, item.skillPath);
        const upstreamHash = computeSkillDirectoryHash(resolved.dir);
        const versionChanged =
          item.sourceType === "npm" &&
          snapshot.version !== undefined &&
          snapshot.version !== item.version;
        const upstreamChanged = upstreamHash !== item.computedHash || versionChanged;

        let state: ExternalSkillState;
        if (!localExists) {
          state = "missing";
        } else if (!upstreamChanged) {
          state = customized ? "customized-up-to-date" : "up-to-date";
        } else {
          state = customized ? "conflict" : "update-available";
        }

        return {
          name,
          lock: item,
          state,
          localExists,
          customized,
          localHash,
          upstreamHash,
          upstreamVersion: snapshot.version,
        };
      } catch (error) {
        return {
          name,
          lock: item,
          state: "source-error",
          localExists,
          customized,
          localHash,
          error: error instanceof Error ? error.message : String(error),
        };
      }
    });
  } finally {
    for (const snapshot of upstreamSnapshots.values()) {
      snapshot.cleanup?.();
    }
  }
}

export type ExternalSyncOutcome = {
  updated: Array<{ name: string; hash: string; version?: string }>;
  failed: Array<{ name: string; error: string }>;
};

/** Sync or upgrade selected locked external skills into skills/ and update skills-lock.json. */
export function applyExternalSkillUpdates(
  root: string,
  targetNames: readonly string[],
): ExternalSyncOutcome {
  if (!targetNames.length) return { updated: [], failed: [] };
  const lock = readSkillsLock(root);
  const skillsRoot = join(root, "skills");
  const selected = targetNames.filter((name) => Boolean(lock.skills[name]));
  const githubSources = new Set(
    selected
      .filter((name) => lock.skills[name].sourceType === "github")
      .map((name) => lock.skills[name].source),
  );

  const clonedRepos = new Map<string, { repoDir?: string; error?: string; cleanup?: () => void }>();
  const updated: ExternalSyncOutcome["updated"] = [];
  const failed: ExternalSyncOutcome["failed"] = [];

  try {
    for (const source of githubSources) {
      try {
        clonedRepos.set(source, cloneGitHubRepo(source));
      } catch (error) {
        clonedRepos.set(source, {
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }

    for (const name of selected) {
      try {
        if (!isValidSkillName(name)) {
          throw new Error(`非法 Skill 名称：${name}`);
        }
        const entry = lock.skills[name];
        let sourceRoot: string;
        let upstreamVersion: string | undefined;

        if (entry.sourceType === "github") {
          const cloned = clonedRepos.get(entry.source);
          if (!cloned || cloned.error || !cloned.repoDir) {
            throw new Error(cloned?.error ?? `未找到 ${entry.source} 的临时仓库`);
          }
          sourceRoot = cloned.repoDir;
        } else {
          sourceRoot = join(root, "node_modules", ...entry.source.split("/"));
          const pkgJson = join(sourceRoot, "package.json");
          if (lstatSync(pkgJson, { throwIfNoEntry: false })?.isFile()) {
            const parsed = JSON.parse(readFileSync(pkgJson, "utf8")) as { version?: unknown };
            if (typeof parsed.version === "string") upstreamVersion = parsed.version;
          }
        }

        const resolved = resolveSourceSkillDir(sourceRoot, name, entry.skillPath);
        const nextHash = computeSkillDirectoryHash(resolved.dir);
        installSkillDirectory(resolved.dir, join(skillsRoot, name));

        lock.skills[name] = {
          ...entry,
          skillPath: resolved.resolvedSkillPath,
          computedHash: nextHash,
          ...(upstreamVersion ? { version: upstreamVersion } : {}),
        };
        updated.push({ name, hash: nextHash, version: upstreamVersion });
      } catch (error) {
        failed.push({ name, error: error instanceof Error ? error.message : String(error) });
      }
    }

    if (updated.length > 0) writeSkillsLock(root, lock);
    return { updated, failed };
  } finally {
    for (const cloned of clonedRepos.values()) {
      cloned.cleanup?.();
    }
  }
}

/** Browse a GitHub repo source once and return discovered skills plus an installer callback. */
export function openGitHubSkillSource(input: string): {
  source: string;
  skills: DiscoveredSkill[];
  installSelected: (root: string, skillNames: readonly string[]) => string[];
  cleanup: () => void;
} {
  const { source } = normalizeGitHubSource(input);
  const cloned = cloneGitHubRepo(source);
  const skills = discoverSkillsInDirectory(cloned.repoDir);

  return {
    source,
    skills,
    installSelected(root, skillNames) {
      const lock = readSkillsLock(root);
      const skillsRoot = join(root, "skills");
      const chosenSet = new Set(skillNames);
      const installed: string[] = [];

      for (const skill of skills) {
        if (!chosenSet.has(skill.name)) continue;
        installSkillDirectory(skill.directory, join(skillsRoot, skill.name));
        lock.skills[skill.name] = {
          source,
          sourceType: "github",
          skillPath: skill.skillPath,
          computedHash: computeSkillDirectoryHash(skill.directory),
        };
        installed.push(skill.name);
      }

      if (installed.length > 0) writeSkillsLock(root, lock);
      return installed;
    },
    cleanup: cloned.cleanup,
  };
}

/** Import selected skills from an installed npm package into skills/ and skills-lock.json. */
export function installNpmSkills(
  root: string,
  pkg: DiscoveredNpmPackage,
  skillNames: readonly string[],
) {
  const lock = readSkillsLock(root);
  const skillsRoot = join(root, "skills");
  const chosenSet = new Set(skillNames);
  const installed: string[] = [];

  for (const skill of pkg.skills) {
    if (!chosenSet.has(skill.name)) continue;
    installSkillDirectory(skill.directory, join(skillsRoot, skill.name));
    lock.skills[skill.name] = {
      source: pkg.packageName,
      sourceType: "npm",
      skillPath: skill.skillPath,
      version: pkg.version,
      computedHash: computeSkillDirectoryHash(skill.directory),
    };
    installed.push(skill.name);
  }

  if (installed.length > 0) writeSkillsLock(root, lock);
  return installed;
}
