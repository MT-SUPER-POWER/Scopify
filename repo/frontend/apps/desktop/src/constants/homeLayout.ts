/** 窄面板沿用紧凑列宽，宽面板给封面留足空间再增加第六列。 */
export const HOME_CARD_GRID_CLASS_NAME =
  "grid w-full min-w-0 grid-cols-[repeat(auto-fill,minmax(min(100%,clamp(204px,18%,220px)),1fr))] gap-x-1 gap-y-4";

/** 横卡与骨架共用行高，折叠时容纳两行和中间的 12px 间距。 */
export const HOME_SHORTCUT_MIN_COLUMN_WIDTH = 290;
export const HOME_SHORTCUT_GAP = 12;
export const HOME_SHORTCUT_GRID_CLASS_NAME =
  "grid w-full min-w-0 auto-rows-[5rem] grid-cols-[repeat(auto-fill,minmax(min(100%,290px),1fr))] gap-3";
export const HOME_SHORTCUT_COLLAPSED_HEIGHT = "172px";

/** 翻页只改变透明度，避免与侧栏调整和网格换行的位移叠加。 */
export const HOME_GRID_PAGE_FADE = {
  initial: { opacity: 0.65 },
  animate: { opacity: 1 },
  exit: { opacity: 0.65 },
  transition: { duration: 0.12, ease: "easeOut" },
} as const;
