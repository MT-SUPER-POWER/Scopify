import { searchCommands } from "@/lib/commandWorkspace/commandSearch";
import { FOLIA_LYRIC_COMMANDS } from "@/constants/foliaLyricCommands";
import { buildPersonalFmCommands } from "@/lib/commandWorkspace/personalFmCommands";
import { DESKTOP_FOLIA_VISUALIZER_OPTIONS } from "@/constants/desktopPlaybackController";
import { FOLIA_VISUALIZER_DESCRIPTIONS } from "@/constants/foliaCommandDescriptions";
import type { FoliaCommandCatalogOptions } from "@/types/commandWorkspace/model";
import type { FoliaCommandEntry, FoliaCommandGroup } from "@/types/lyrics/folia/commands";
import type { TranslateFn } from "@/types/i18n/model";

export function buildFoliaCommands(
  t: TranslateFn,
  options: FoliaCommandCatalogOptions = { personalFmModes: true },
): FoliaCommandEntry[] {
  const entries: Omit<FoliaCommandEntry, "path">[] = [
    ...(options.personalFmModes ? buildPersonalFmCommands(t) : []),
    ...FOLIA_LYRIC_COMMANDS,
    ...(options.nebbiaControls
      ? ([
          {
            id: "folia-nebbia-cycle-behind",
            parentId: "folia-visualizers",
            label: t("folia.options.nebbiaCycleBehind"),
            summary: t("folia.options.nebbiaCycleBehindHint"),
            keywords: "nebbia window scene aquarium dream sea glow 雾笺 切换窗外 水族箱 梦海流萤",
            action: { kind: "nebbia-cycle", control: "behind" },
          },
          {
            id: "folia-nebbia-cycle-glass",
            parentId: "folia-visualizers",
            label: t("folia.options.nebbiaCycleGlass"),
            summary: t("folia.options.nebbiaCycleGlassHint"),
            keywords: "nebbia window glass rain dew condensation snow 雾笺 玻璃 雨窗 凝露 融雪",
            action: { kind: "nebbia-cycle", control: "glass" },
          },
        ] as const)
      : []),
    {
      id: "folia-settings",
      parentId: null,
      label: "Folia 设置",
      summary: "可视化、歌词、视觉设置与主题工作台",
      keywords: "folia settings 配色 外观",
      action: { kind: "group", group: "folia-settings" },
    },
    {
      id: "folia-stage-panel",
      parentId: "folia-settings",
      label: "舞台控制面板",
      summary: "展开歌曲控制、歌词、封面与队列面板",
      keywords: "stage panel 舞台控制面板 播放抽屉",
      action: { kind: "stage-panel" },
    },
    {
      id: "folia-visualizers",
      parentId: "folia-settings",
      label: "选择可视化",
      summary: "切换 Folia 歌词演出效果",
      keywords: "folia visualizer 渲染器",
      action: { kind: "group", group: "folia-visualizers" },
    },
    {
      id: "folia-open-settings",
      parentId: "folia-settings",
      label: "打开 Folia 设置",
      summary: "直接打开 Folia 设置窗口（歌词动画、背景、字体、字幕与全局设置）",
      keywords: "folia settings visual 打开 设置 弹窗 窗口 面板 视觉",
      action: { kind: "settings", section: "visualizer" },
    },
    {
      id: "folia-visual-settings",
      parentId: "folia-settings",
      label: "视觉设置",
      summary: "歌词动画、背景、字体、字幕与全局设置",
      keywords: "visual settings 样式",
      action: { kind: "group", group: "folia-visual-settings" },
    },
    {
      id: "folia-theme-library",
      parentId: "folia-settings",
      label: t("folia.options.themeLibrary"),
      summary: "浏览、编辑、导入与应用主题配色",
      keywords: "theme library 主题库 主题工作台",
      action: { kind: "theme" },
    },
    {
      id: "folia-common",
      parentId: "folia-visual-settings",
      label: t("folia.options.previewCommonSettings"),
      summary: "字体、字号、歌词偏移与全局显示",
      keywords: "common font 字体 字号 延迟 同步",
      action: { kind: "settings", section: "common" },
    },
    {
      id: "folia-lyrics",
      parentId: "folia-visual-settings",
      label: "歌词与可视化设置",
      summary: "当前可视化的动画、布局与效果参数",
      keywords: "lyrics visualizer 动画 强度 透明度",
      action: { kind: "settings", section: "visualizer" },
    },
    {
      id: "folia-background",
      parentId: "folia-visual-settings",
      label: "背景设置",
      summary: "背景效果、图片与显示参数",
      keywords: "background 图片 蒙版 暗角",
      action: { kind: "settings", section: "background" },
    },
    {
      id: "folia-subtitle",
      parentId: "folia-visual-settings",
      label: t("folia.options.previewSubtitleSettings"),
      summary: "和声、翻译字幕、字体与字号",
      keywords: "subtitle translation harmony 翻译 字幕 和声",
      action: { kind: "settings", section: "subtitle" },
    },
    {
      id: "folia-global",
      parentId: "folia-visual-settings",
      label: t("folia.options.lyricsGlobalSettings"),
      summary: "歌词偏移、视频导出、光标隐藏、副歌标记与渲染质量",
      keywords: "global lyrics offset export quality performance 全局 偏移 导出 质量 性能",
      action: { kind: "settings", section: "global" },
    },
    ...DESKTOP_FOLIA_VISUALIZER_OPTIONS.map((option) => ({
      id: `folia-mode-${option.value}`,
      parentId: "folia-visualizers" as const,
      label: t(option.labelKey),
      summary: FOLIA_VISUALIZER_DESCRIPTIONS[option.value] ?? "Folia 歌词可视化",
      keywords: `folia visualizer ${option.value}`,
      action: { kind: "visualizer" as const, mode: option.value },
    })),
  ];
  return entries.map((entry) => {
    const parents: string[] = [];
    let parent = entries.find((item) => item.id === entry.parentId);
    while (parent) {
      parents.unshift(parent.label);
      parent = entries.find((item) => item.id === parent?.parentId);
    }
    return { ...entry, path: parents.join(" › ") };
  });
}

export function filterFoliaCommands(
  entries: FoliaCommandEntry[],
  group: FoliaCommandGroup | null,
  query: string,
) {
  if (!query.trim()) return entries.filter((entry) => entry.parentId === group);
  const scoped = group
    ? entries.filter((entry) => {
        let parent = entry.parentId;
        while (parent && parent !== group)
          parent = entries.find((item) => item.id === parent)?.parentId ?? null;
        return parent === group;
      })
    : entries;
  return searchCommands(scoped, (entry) => entry, query).map((hit) => hit.item);
}
