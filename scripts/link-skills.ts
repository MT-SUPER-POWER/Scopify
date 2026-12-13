import {
  lstatSync,
  type Stats,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readlinkSync,
  realpathSync,
  renameSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  cancel,
  confirm,
  intro,
  isCancel,
  multiselect as promptMultiselect,
  note,
  outro,
  select,
  spinner,
  text,
  type MultiSelectOptions,
} from "@clack/prompts";
import {
  applyExternalSkillUpdates,
  checkExternalSkills,
  discoverNpmPackagesWithSkills,
  installNpmSkills,
  isValidSkillName,
  openGitHubSkillSource,
  readSkillsLock,
} from "./skill-external";
import {
  getManifestIncludedSkills,
  planManifestLink,
  planManifestUnlink,
  writeManifestSkills,
  type ManifestLinkPlan,
} from "./skill-manifest";
import {
  getToolMode,
  normalizeToolDirectory,
  readToolTargets,
  saveToolTarget,
  validateToolDirectory,
  type ToolTarget,
} from "./skill-tool-targets";

const root = realpathSync(fileURLToPath(new URL("../", import.meta.url)));
const sourceRoot = join(root, "skills");

const LOGO_LINES = [
  "          ███████╗ ██╗  ██╗ ██╗ ██╗      ██╗      ███████╗",
  "          ██╔════╝ ██║ ██╔╝ ██║ ██║      ██║      ██╔════╝",
  "          ███████╗ █████╔╝  ██║ ██║      ██║      ███████╗",
  "          ╚════██║ ██╔═██╗  ██║ ██║      ██║      ╚════██║",
  "          ███████║ ██║  ██╗ ██║ ███████╗ ███████╗ ███████║",
  "          ╚══════╝ ╚═╝  ╚═╝ ╚═╝ ╚══════╝ ╚══════╝ ╚══════╝",
  "███╗   ███╗  █████╗  ███╗   ██╗  █████╗   ██████╗  ███████╗ ██████╗ ",
  "████╗ ████║ ██╔══██╗ ████╗  ██║ ██╔══██╗ ██╔════╝  ██╔════╝ ██╔══██╗",
  "██╔████╔██║ ███████║ ██╔██╗ ██║ ███████║ ██║  ███╗ █████╗   ██████╔╝",
  "██║╚██╔╝██║ ██╔══██║ ██║╚██╗██║ ██╔══██║ ██║   ██║ ██╔══╝   ██╔══██╗",
  "██║ ╚═╝ ██║ ██║  ██║ ██║ ╚████║ ██║  ██║ ╚██████╔╝ ███████╗ ██║  ██║",
  "╚═╝     ╚═╝ ╚═╝  ╚═╝ ╚═╝  ╚═══╝ ╚═╝  ╚═╝  ╚═════╝  ╚══════╝ ╚═╝  ╚═╝",
];

type LinkPlan = {
  name: string;
  directory: string;
  destination: string;
  source: string;
  entry: Stats | undefined;
  action: "Already linked" | "Link" | "Back up and link" | "Keep existing";
};

const actionLabels: Record<LinkPlan["action"], string> = {
  "Already linked": "已链接",
  Link: "链接",
  "Back up and link": "备份并链接",
  "Keep existing": "保留现有项",
};

function renderLogo(summary: string) {
  const useColor = Boolean(process.stdout.isTTY) && !process.env.NO_COLOR;
  const lines = LOGO_LINES.map((line) => {
    if (!useColor) return line;
    return line
      .replaceAll(/█+/g, (seg) => `\x1b[96m${seg}\x1b[0m`)
      .replaceAll(/[╔╗╚╝═║]+/g, (seg) => `\x1b[90m${seg}\x1b[0m`);
  });
  const subtitle = useColor ? `\x1b[2m  Scopify · ${summary}\x1b[0m` : `  Scopify · ${summary}`;
  console.log(`\n${lines.join("\n")}\n${subtitle}\n`);
}

function multiselect<Value>({ message, ...options }: MultiSelectOptions<Value>) {
  return promptMultiselect<Value>({
    ...options,
    message: `${message}\na 全选或清空  ·  i 反选`,
  });
}

function entryAt(path: string) {
  return lstatSync(path, { throwIfNoEntry: false });
}

function checkDirectory(path: string) {
  const entry = entryAt(path);
  if (entry && !entry.isDirectory()) {
    throw new Error(`${relative(root, path)} 必须是普通目录。`);
  }
  return entry;
}

/** Inspect each path component so tool directories cannot redirect writes through symlinks. */
function getToolDirectory(directory: string, create = false) {
  let path = root;
  for (const part of directory.split("/")) {
    path = join(path, part);
    if (checkDirectory(path)) continue;
    if (!create) return undefined;
    try {
      mkdirSync(path);
    } catch (error) {
      if (!checkDirectory(path)) throw error;
    }
  }
  return path;
}

function chooseTools(tools: ToolTarget[]) {
  return multiselect<ToolTarget>({
    message: "选择 AI 工具",
    options: tools.map((tool) => ({
      value: tool,
      label: tool.label,
      hint: getToolMode(tool) === "manifest" ? `${tool.directory} (include_only)` : tool.directory,
    })),
  });
}

function isSkillDirectory(path: string) {
  return entryAt(path)?.isDirectory() && entryAt(join(path, "SKILL.md"))?.isFile();
}

function listLocalSkills() {
  if (!entryAt(sourceRoot)?.isDirectory()) return [];
  return readdirSync(sourceRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && isSkillDirectory(join(sourceRoot, entry.name)))
    .map((entry) => entry.name)
    .sort();
}

function pointsToSource(destination: string, entry: Stats | undefined, source: string) {
  if (!entry?.isSymbolicLink()) return false;
  const target = resolve(dirname(destination), readlinkSync(destination));
  return relative(source, target) === "";
}

function matchesPreview(current: Stats, entry: Stats | undefined) {
  if (!entry) return false;
  return (
    current.ino === entry.ino && current.dev === entry.dev && current.ctimeMs === entry.ctimeMs
  );
}

function createLink(source: string, destination: string) {
  if (process.platform === "win32") {
    symlinkSync(source, destination, "junction");
  } else {
    symlinkSync(relative(dirname(destination), source), destination, "dir");
  }
}

/** Move the conflicting entry aside and restore it if link creation fails and the path is free. */
function replaceEntry(source: string, destination: string, backup: string) {
  renameSync(destination, backup);
  try {
    createLink(source, destination);
  } catch (error) {
    if (!entryAt(destination)) renameSync(backup, destination);
    throw error;
  }
}

function planDirectoryLinks(selectedTargets: ToolTarget[], names: string[]): LinkPlan[] {
  return selectedTargets
    .filter((tool) => getToolMode(tool) === "link")
    .flatMap(({ directory }) => {
      const targetRoot = getToolDirectory(directory);
      return names.map((name) => {
        const source = join(sourceRoot, name);
        const destination = join(root, directory, name);
        const entry = targetRoot ? entryAt(destination) : undefined;
        const action = pointsToSource(destination, entry, source) ? "Already linked" : "Link";
        return { name, directory, source, destination, entry, action };
      });
    });
}

function applyDirectoryLinks(plan: LinkPlan[]) {
  const backupRoots = new Map<string, string>();

  for (const item of plan) {
    const { action, directory, destination, source, entry, name } = item;
    if (action !== "Link" && action !== "Back up and link") continue;
    getToolDirectory(directory, true);
    const current = entryAt(destination);
    if (pointsToSource(destination, current, source)) continue;
    if (action === "Back up and link" && current) {
      if (!matchesPreview(current, entry)) {
        throw new Error(`${relative(root, destination)} 在预览后有变动，请重新运行。`);
      }
      const backupParent = dirname(dirname(destination));
      let backupRoot = backupRoots.get(backupParent);
      if (!backupRoot) {
        backupRoot = mkdtempSync(join(backupParent, "skills-backup-"));
        backupRoots.set(backupParent, backupRoot);
      }
      const backup = join(backupRoot, name);
      replaceEntry(source, destination, backup);
      note(relative(root, backup), "已备份");
    } else {
      createLink(source, destination);
    }
  }
}

function findProjectLinks(selectedTargets: ToolTarget[]) {
  return selectedTargets
    .filter((tool) => getToolMode(tool) === "link")
    .flatMap(({ directory }) => {
      const targetRoot = getToolDirectory(directory);
      if (!targetRoot) return [];

      return readdirSync(targetRoot)
        .sort()
        .flatMap((name) => {
          const destination = join(targetRoot, name);
          const entry = entryAt(destination);
          const source = join(sourceRoot, name);
          return entry && pointsToSource(destination, entry, source)
            ? [{ directory, destination, source, entry }]
            : [];
        });
    });
}

async function distributeSkills(tools: ToolTarget[], namesToLink: string[], preMessage?: string[]) {
  if (!namesToLink.length) {
    if (preMessage?.length) note(preMessage.join("\n"), "已完成");
    return;
  }

  const selectedTargets = await chooseTools(tools);
  if (isCancel(selectedTargets)) return cancel("已取消。");

  const dirPlan = planDirectoryLinks(selectedTargets, namesToLink);
  const manifestPlans: Array<{ tool: ToolTarget; plan: ManifestLinkPlan }> = selectedTargets
    .filter((tool) => getToolMode(tool) === "manifest")
    .map((tool) => ({
      tool,
      plan: planManifestLink(root, namesToLink, tool.directory),
    }));

  const conflicts = dirPlan.filter(({ entry, action }) => entry && action !== "Already linked");
  if (conflicts.length) {
    const replacements = await multiselect({
      message: "选择要备份并替换的同名项",
      options: conflicts.map(({ destination }) => ({
        value: destination,
        label: relative(root, destination),
      })),
      required: false,
    });
    if (isCancel(replacements)) return cancel("已取消。");
    for (const conflict of conflicts) {
      conflict.action = replacements.includes(conflict.destination)
        ? "Back up and link"
        : "Keep existing";
    }
  }

  const preview: string[] = [...(preMessage ?? [])];
  for (const { action, destination } of dirPlan) {
    preview.push(`${actionLabels[action]}  ${relative(root, destination)}`);
  }
  for (const { tool, plan } of manifestPlans) {
    for (const name of plan.added) {
      preview.push(`启用  ${tool.directory} (+${name})`);
    }
    for (const name of plan.alreadyIncluded) {
      preview.push(`已启用  ${tool.directory} (${name})`);
    }
    if (plan.hadUnscopedEntry) {
      preview.push(`收窄  ${tool.directory} 将转为 include_only 白名单`);
    }
  }

  note(preview.join("\n"), "预览");

  const hasDirChanges = dirPlan.some(
    ({ action }) => action === "Link" || action === "Back up and link",
  );
  const hasManifestChanges = manifestPlans.some(
    ({ plan }) => plan.added.length > 0 || plan.hadUnscopedEntry,
  );
  if (!hasDirChanges && !hasManifestChanges) {
    return outro("无需更改。");
  }

  const approved = await confirm({ message: "应用这些更改？", initialValue: false });
  if (isCancel(approved) || !approved) return cancel("已取消。");

  if (!checkDirectory(sourceRoot)) throw new Error("预览后 skills/ 已被移除。");
  for (const name of namesToLink) {
    if (!isSkillDirectory(join(sourceRoot, name))) {
      throw new Error(`skills/${name}/SKILL.md 在预览后有变动，请重新运行。`);
    }
  }

  applyDirectoryLinks(dirPlan);
  for (const { tool, plan } of manifestPlans) {
    if (plan.added.length > 0 || plan.hadUnscopedEntry) {
      writeManifestSkills(root, plan.nextIncluded, tool.directory);
    }
  }
  outro("更改已应用。");
}

async function unlinkProjectSkills(tools: ToolTarget[]) {
  const selectedTargets = await chooseTools(tools);
  if (isCancel(selectedTargets)) return cancel("已取消。");

  const links = findProjectLinks(selectedTargets);
  const manifestTargets = selectedTargets
    .filter((tool) => getToolMode(tool) === "manifest")
    .flatMap((tool) =>
      getManifestIncludedSkills(root, tool.directory).map((name) => ({ tool, name })),
    );

  if (!links.length && !manifestTargets.length) {
    return outro("所选工具没有项目 Skill 链接或配置。");
  }

  type RemovalItem =
    | { kind: "link"; directory: string; destination: string; source: string; entry: Stats }
    | { kind: "manifest"; tool: ToolTarget; name: string };

  const sourceExists = entryAt(sourceRoot)?.isDirectory();
  const options: Array<{ value: RemovalItem; label: string; hint?: string }> = [
    ...links.map((link) => ({
      value: { kind: "link" as const, ...link },
      label: relative(root, link.destination),
      hint: sourceExists && isSkillDirectory(link.source) ? undefined : "源 Skill 已缺失",
    })),
    ...manifestTargets.map(({ tool, name }) => ({
      value: { kind: "manifest" as const, tool, name },
      label: `${tool.directory} (${name})`,
      hint:
        sourceExists && isSkillDirectory(join(sourceRoot, name))
          ? "include_only"
          : "源 Skill 已缺失",
    })),
  ];

  const selectedRemovals = await multiselect<RemovalItem>({
    message: "选择要移除的项目 Skill 链接 / 启用项",
    options,
  });
  if (isCancel(selectedRemovals)) return cancel("已取消。");

  const previewLines = selectedRemovals.map((item) =>
    item.kind === "link"
      ? `取消链接  ${relative(root, item.destination)}`
      : `移除启用  ${item.tool.directory} (-${item.name})`,
  );
  note(previewLines.join("\n"), "预览");

  const approved = await confirm({ message: "移除这些 Skill 配置？", initialValue: false });
  if (isCancel(approved) || !approved) return cancel("已取消。");

  let removed = 0;
  for (const item of selectedRemovals) {
    if (item.kind !== "link") continue;
    if (!getToolDirectory(item.directory)) continue;
    const current = entryAt(item.destination);
    if (!current) continue;
    if (
      !matchesPreview(current, item.entry) ||
      !pointsToSource(item.destination, current, item.source)
    ) {
      throw new Error(`${relative(root, item.destination)} 在预览后有变动，请重新运行。`);
    }
    unlinkSync(item.destination);
    removed++;
  }

  const manifestRemovalsByFile = new Map<string, string[]>();
  for (const item of selectedRemovals) {
    if (item.kind !== "manifest") continue;
    const list = manifestRemovalsByFile.get(item.tool.directory) ?? [];
    list.push(item.name);
    manifestRemovalsByFile.set(item.tool.directory, list);
  }
  for (const [manifestPath, names] of manifestRemovalsByFile) {
    const plan = planManifestUnlink(root, names, manifestPath);
    if (plan.removed.length > 0) {
      writeManifestSkills(root, plan.nextIncluded, manifestPath);
      removed += plan.removed.length;
    }
  }

  outro(removed ? `已移除 ${removed} 项 Skill 配置。` : "所选配置已移除。");
}

/** Collect a tool name and directory, then save the choice after confirmation. */
async function addTool(tools: ToolTarget[]) {
  const label = await text({
    message: "AI 工具名称",
    placeholder: "My AI",
    validate: (value) => (value?.trim() ? undefined : "请输入工具名称。"),
  });
  if (isCancel(label)) return false;

  const input = await text({
    message: "项目内的 Skill 目录",
    placeholder: ".my-ai/skills",
    validate(value) {
      try {
        const directory = normalizeToolDirectory(value ?? "");
        validateToolDirectory(directory, tools);
        getToolDirectory(directory);
      } catch (error) {
        return error instanceof Error ? error.message : String(error);
      }
    },
  });
  if (isCancel(input)) return false;

  const tool = { label: label.trim(), directory: normalizeToolDirectory(input) };
  note(`${tool.label}  ${tool.directory}`, "预览");
  const approved = await confirm({ message: "保存此 AI 工具？", initialValue: false });
  if (isCancel(approved) || !approved) return false;
  getToolDirectory(tool.directory);
  saveToolTarget(root, tool);
  tools.push(tool);
  note(`${tool.label}  ${tool.directory}`, "已添加 AI 工具");
  return true;
}

/** Validate a portable directory name and collect the frontmatter without writing files. */
async function promptForNewSkill() {
  const name = await text({
    message: "新 Skill 名称",
    placeholder: "my-skill",
    validate(value) {
      if (!value || !isValidSkillName(value)) {
        return "使用最多 64 个小写字母、数字和单连字符。";
      }
      if (entryAt(join(sourceRoot, value))) {
        return "该目录名不可用。";
      }
    },
  });
  if (isCancel(name)) return name;

  const description = await text({
    message: "描述 Skill 的用途和适用场景",
    validate(value) {
      const trimmed = value?.trim();
      if (!trimmed) return "请输入描述。";
      if (trimmed.length > 1024) return "描述最多 1024 个字符。";
    },
  });
  if (isCancel(description)) return description;
  return { name, description: description.trim() };
}

function createSkill({ name, description }: { name: string; description: string }) {
  mkdirSync(sourceRoot, { recursive: true });
  const directory = join(sourceRoot, name);
  mkdirSync(directory);
  const content = `---\nname: ${JSON.stringify(name)}\ndescription: ${JSON.stringify(description)}\n---\n\n# ${name}\n`;
  writeFileSync(join(directory, "SKILL.md"), content, { flag: "wx" });
}

async function syncMissingExternalSkills(tools: ToolTarget[]) {
  const missing = checkExternalSkills(root).filter((item) => item.state === "missing");
  if (!missing.length) {
    return outro("skills-lock.json 中的外部 Skills 已全部存在于 skills/。");
  }

  const chosen = await multiselect({
    message: "选择要从上游拉取到 skills/ 的缺失外部 Skills",
    options: missing.map((item) => ({
      value: item.name,
      label: item.name,
      hint: `${item.lock.sourceType}: ${item.lock.source}`,
    })),
    initialValues: missing.map((item) => item.name),
  });
  if (isCancel(chosen)) return cancel("已取消。");

  const s = spinner();
  s.start("正在拉取外部 Skills...");
  const { updated, failed } = applyExternalSkillUpdates(root, chosen);
  s.stop(`已同步 ${updated.length} 个外部 Skills 到 skills/`);

  if (failed.length) {
    note(
      failed.map((item) => `${item.name}: ${item.error}`).join("\n"),
      "以下外部 Skills 未能同步",
    );
  }
  if (!updated.length) {
    return outro("未同步任何外部 Skill。");
  }

  const shouldLink = await confirm({
    message: "是否立即把刚同步的 Skills 分配给 AI 工具？",
    initialValue: true,
  });
  if (!isCancel(shouldLink) && shouldLink) {
    await distributeSkills(
      tools,
      updated.map((item) => item.name),
    );
  } else {
    outro("外部 Skills 同步完成。");
  }
}

async function checkAndUpgradeExternalSkills() {
  const lock = readSkillsLock(root);
  if (!Object.keys(lock.skills).length) {
    return outro("skills-lock.json 暂无外部 Skills 记录。");
  }

  const s = spinner();
  s.start("正在检查上游版本与本地定制状态...");
  const results = checkExternalSkills(root, { fetchUpstream: true });
  s.stop("检查完成");

  const summaryLines = results.map((item) => {
    const labelMap: Record<typeof item.state, string> = {
      missing: "缺失（未落地到 skills/）",
      "up-to-date": "已是最新",
      "customized-up-to-date": "已是最新（有本地定制）",
      "update-available": "可升级",
      conflict: "上游有更新 + 有本地定制",
      "source-error": `检查失败：${item.error ?? "未知错误"}`,
    };
    return `${item.name}  [${item.lock.source}]  -> ${labelMap[item.state]}`;
  });
  note(summaryLines.join("\n"), "外部 Skills 状态");

  const actionable = results.filter(
    (item) =>
      item.state === "missing" || item.state === "update-available" || item.state === "conflict",
  );
  if (!actionable.length) {
    return outro("没有需要同步或升级的外部 Skills。");
  }

  const chosen = await multiselect({
    message: "选择要拉取 / 升级覆盖到 skills/ 的外部 Skills",
    options: actionable.map((item) => ({
      value: item.name,
      label: item.name,
      hint:
        item.state === "conflict"
          ? "有本地定制，勾选将覆盖本地修改"
          : item.state === "missing"
            ? "缺失，从上游拉取"
            : "上游有新版本",
    })),
    initialValues: actionable
      .filter((item) => item.state === "update-available" || item.state === "missing")
      .map((item) => item.name),
    required: false,
  });
  if (isCancel(chosen) || !chosen.length) return cancel("未执行升级。");

  const approved = await confirm({
    message: `确认更新这 ${chosen.length} 个 Skill 到 skills/ 并刷新 skills-lock.json？`,
    initialValue: false,
  });
  if (isCancel(approved) || !approved) return cancel("已取消。");

  const applySpinner = spinner();
  applySpinner.start("正在更新外部 Skills...");
  const { updated, failed } = applyExternalSkillUpdates(root, chosen);
  applySpinner.stop(`已更新 ${updated.length} 个外部 Skills`);
  if (failed.length) {
    note(
      failed.map((item) => `${item.name}: ${item.error}`).join("\n"),
      "以下外部 Skills 更新失败",
    );
  }
  outro("可通过 git diff skills/ 审阅上游变更内容。");
}

async function addExternalSkill(tools: ToolTarget[]) {
  const sourceKind = await select<"github" | "npm">({
    message: "选择外部 Skill 来源类型",
    options: [
      { value: "github", label: "GitHub 仓库", hint: "例如 mattpocock/skills / antfu/skills" },
      { value: "npm", label: "已安装的 npm 依赖包", hint: "扫描 node_modules 中自带 skills/ 的包" },
    ],
  });
  if (isCancel(sourceKind)) return cancel("已取消。");

  let imported: string[] = [];

  if (sourceKind === "github") {
    const repoInput = await text({
      message: "输入 GitHub 仓库（owner/repo 或完整 URL）",
      placeholder: "antfu/skills",
      validate: (value) => (value?.trim() ? undefined : "请输入 GitHub 仓库。"),
    });
    if (isCancel(repoInput)) return cancel("已取消。");

    const s = spinner();
    s.start(`正在扫描 ${repoInput.trim()}...`);
    const remote = openGitHubSkillSource(repoInput);
    try {
      s.stop(`发现 ${remote.skills.length} 个 Skills`);
      if (!remote.skills.length) {
        return outro(`${remote.source} 中未发现 SKILL.md。`);
      }

      const chosen = await multiselect({
        message: `选择要收编到 skills/ 的 Skills（来自 ${remote.source}）`,
        options: remote.skills.map((skill) => ({
          value: skill.name,
          label: skill.name,
          hint: entryAt(join(sourceRoot, skill.name))
            ? "已存在于 skills/（勾选将覆盖）"
            : skill.description.slice(0, 48) || skill.skillPath,
        })),
      });
      if (isCancel(chosen)) return cancel("已取消。");

      imported = remote.installSelected(root, chosen);
    } finally {
      remote.cleanup();
    }
  } else {
    const packages = discoverNpmPackagesWithSkills(root);
    if (!packages.length) {
      return outro("node_modules 中未发现带 skills/ 目录的 npm 包。");
    }

    const pkg = await select({
      message: "选择包含 Skills 的 npm 包",
      options: packages.map((item) => ({
        value: item,
        label: `${item.packageName}@${item.version}`,
        hint: `${item.skills.length} 个 skills`,
      })),
    });
    if (isCancel(pkg)) return cancel("已取消。");

    const chosen = await multiselect({
      message: `选择要收编到 skills/ 的 Skills（来自 ${pkg.packageName}）`,
      options: pkg.skills.map((skill) => ({
        value: skill.name,
        label: skill.name,
        hint: entryAt(join(sourceRoot, skill.name))
          ? "已存在于 skills/（勾选将覆盖）"
          : skill.description.slice(0, 48) || skill.skillPath,
      })),
    });
    if (isCancel(chosen)) return cancel("已取消。");

    imported = installNpmSkills(root, pkg, chosen);
  }

  if (!imported.length) return outro("未导入任何 Skill。");
  note(
    imported.map((name) => `已收编  skills/${name}/`).join("\n"),
    "已写入 skills/ 与 skills-lock.json",
  );

  const shouldLink = await confirm({
    message: "是否立即将这些新收编的 Skills 分配给 AI 工具？",
    initialValue: true,
  });
  if (!isCancel(shouldLink) && shouldLink) {
    await distributeSkills(tools, imported);
  } else {
    outro("外部 Skills 已收编。");
  }
}

/** Collect a skill and target selection, then preview all changes before requesting confirmation. */
async function runInteractive() {
  const tools = readToolTargets(root);
  const localSkills = listLocalSkills();
  const lock = readSkillsLock(root);
  const externalStates = checkExternalSkills(root);
  const missingExternalCount = externalStates.filter((item) => item.state === "missing").length;
  const builtinCount = localSkills.filter((name) => !lock.skills[name]).length;
  const vendoredCount = localSkills.length - builtinCount;
  const agyCount = getManifestIncludedSkills(root).length;

  renderLogo(
    `内置 ${builtinCount} · 外部托管 ${vendoredCount}${missingExternalCount ? ` (待同步 ${missingExternalCount})` : ""} · Antigravity 已启用 ${agyCount}`,
  );
  intro("Skills Manager");

  let mode: "link" | "sync" | "upgrade" | "add-external" | "create" | "unlink" | "add-tool";
  do {
    const selected = await select<typeof mode>({
      message: "要执行哪项操作？",
      options: [
        { value: "link", label: "分配 / 链接 Skills", disabled: localSkills.length === 0 },
        {
          value: "sync",
          label: "同步缺失的外部 Skills",
          hint: missingExternalCount ? `${missingExternalCount} 个待拉取` : "全部已同步",
          disabled: missingExternalCount === 0,
        },
        {
          value: "upgrade",
          label: "检查并升级外部 Skills",
          hint: `${Object.keys(lock.skills).length} 个已锁定`,
          disabled: Object.keys(lock.skills).length === 0,
        },
        { value: "add-external", label: "添加外部 Skill（GitHub / npm）" },
        { value: "create", label: "创建项目 Skill" },
        { value: "unlink", label: "取消链接 / 移除启用项" },
        { value: "add-tool", label: "添加自定义 AI 工具" },
      ],
    });
    if (isCancel(selected)) return cancel("已取消。");
    mode = selected;
    if (mode === "add-tool" && !(await addTool(tools))) note("工具设置未保存。");
  } while (mode === "add-tool");

  if (mode === "sync") return syncMissingExternalSkills(tools);
  if (mode === "upgrade") return checkAndUpgradeExternalSkills();
  if (mode === "add-external") return addExternalSkill(tools);
  if (mode === "unlink") return unlinkProjectSkills(tools);

  if (mode === "create") {
    const newSkill = await promptForNewSkill();
    if (isCancel(newSkill)) return cancel("已取消。");
    const currentNames = listLocalSkills();
    const namesToLink = await multiselect({
      message: "选择要分配的 Skills，直接按 Enter 则仅创建",
      options: [
        { value: newSkill.name, hint: "新 Skill" },
        ...currentNames.map((name) => ({
          value: name,
          hint: lock.skills[name] ? `外部: ${lock.skills[name].source}` : "项目内置",
        })),
      ],
      required: false,
    });
    if (isCancel(namesToLink)) return cancel("已取消。");

    createSkill(newSkill);
    if (!namesToLink.length) {
      note(`创建  skills/${newSkill.name}/SKILL.md`, "已完成");
      return outro("项目 Skill 已创建。");
    }
    return distributeSkills(tools, namesToLink, [`创建  skills/${newSkill.name}/SKILL.md`]);
  }

  if (!checkDirectory(sourceRoot)) throw new Error("项目根目录缺少 skills/。");
  const namesToLink = await multiselect({
    message: "选择要分配 / 链接的 Skills",
    options: localSkills.map((name) => ({
      value: name,
      hint: lock.skills[name] ? `外部: ${lock.skills[name].source}` : "项目内置",
    })),
  });
  if (isCancel(namesToLink)) return cancel("已取消。");
  return distributeSkills(tools, namesToLink);
}

function printStatus() {
  const tools = readToolTargets(root);
  const localSkills = listLocalSkills();
  const lock = readSkillsLock(root);
  const externalStates = checkExternalSkills(root);

  renderLogo(`本地 skills/ 共 ${localSkills.length} 个`);
  console.log("项目与外部收编 (skills/):");
  for (const name of localSkills) {
    const locked = lock.skills[name];
    const tag = locked ? `[外部: ${locked.source}]` : "[内置]";
    console.log(`  - ${name} ${tag}`);
  }

  const missing = externalStates.filter((item) => item.state === "missing");
  if (missing.length) {
    console.log("\n锁定但尚未拉取到 skills/ 的外部 Skills (运行 pnpm run skills -- sync):");
    for (const item of missing) {
      console.log(`  - ${item.name} (${item.lock.sourceType}: ${item.lock.source})`);
    }
  }

  console.log("\n各 AI 工具当前配置:");
  for (const tool of tools) {
    if (getToolMode(tool) === "manifest") {
      const enabled = getManifestIncludedSkills(root, tool.directory);
      console.log(
        `  - ${tool.label} (${tool.directory}): ${enabled.length ? enabled.join(", ") : "(未启用)"}`,
      );
    } else {
      const links = findProjectLinks([tool]);
      const names = links.map((link) => relative(join(root, tool.directory), link.destination));
      console.log(
        `  - ${tool.label} (${tool.directory}): ${names.length ? names.join(", ") : "(未链接)"}`,
      );
    }
  }
}

function runSyncCommand() {
  const missing = checkExternalSkills(root).filter((item) => item.state === "missing");
  if (!missing.length) {
    console.log("skills-lock.json 中的外部 Skills 已全部存在于 skills/。");
    return;
  }
  const { updated, failed } = applyExternalSkillUpdates(
    root,
    missing.map((item) => item.name),
  );
  if (updated.length) {
    console.log(
      `已同步 ${updated.length} 个外部 Skills 到 skills/: ${updated.map((s) => s.name).join(", ")}`,
    );
  }
  if (failed.length) {
    for (const item of failed) {
      console.warn(`跳过 ${item.name}：${item.error}`);
    }
  }
}

try {
  const args = process.argv.slice(2);
  if (args.length === 1 && ["--help", "-h"].includes(args[0])) {
    console.log(
      [
        "用法：bun scripts/link-skills.ts [子命令]",
        "无参数：进入交互式 SKILLS MANAGER（分配 Skills、同步/升级外部 Skills、Antigravity include_only 适配）",
        "子命令：",
        "  status   查看 skills/、skills-lock.json 与各 AI 工具当前启用状态",
        "  sync     按 skills-lock.json 补齐缺失到 skills/ 的外部 Skills",
        "多选快捷键：a 全选或清空，i 反选。",
      ].join("\n"),
    );
  } else if (args.length === 1 && args[0] === "status") {
    printStatus();
  } else if (args.length === 1 && args[0] === "sync") {
    runSyncCommand();
  } else {
    if (args.length) throw new Error("用法：bun scripts/link-skills.ts [status|sync|--help]");
    if (!process.stdin.isTTY || !process.stdout.isTTY) {
      throw new Error(
        "请在交互式终端中运行 bun scripts/link-skills.ts（或使用 status / sync 子命令）。",
      );
    }
    await runInteractive();
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
