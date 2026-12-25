import type { BrowserWindow } from "electron";

/** 隐藏系统标题栏后，窗口按钮叠加在渲染层顶栏上；高度与顶栏行（外边距 8px + 顶栏 48px）对齐。 */
export const MAIN_WINDOW_TITLE_BAR_HEIGHT = 56;

const TRANSPARENT = "rgba(0,0,0,0)";

interface TitleBarOverlayState {
  hidden: boolean;
  symbolColor: string;
}

const states = new WeakMap<BrowserWindow, TitleBarOverlayState>();

function getState(window: BrowserWindow) {
  let state = states.get(window);
  if (!state) {
    state = { hidden: false, symbolColor: "white" };
    states.set(window, state);
  }
  return state;
}

/**
 * 把符号颜色写到原生窗口按钮叠加层上
 * @param window - 主窗口
 * @param symbolColor - 按钮符号的 CSS 颜色
 */
function applyTitleBarOverlay(window: BrowserWindow, symbolColor: string) {
  // setTitleBarOverlay 仅 Windows / Linux 支持；macOS 红绿灯明暗外观由 nativeTheme 同步
  if (process.platform === "darwin" || window.isDestroyed()) return;
  if (typeof window.setTitleBarOverlay !== "function") return;
  try {
    window.setTitleBarOverlay({
      color: TRANSPARENT,
      height: MAIN_WINDOW_TITLE_BAR_HEIGHT,
      symbolColor,
    });
  } catch (error) {
    // 没有启用叠加层的窗口（例如隔离的冒烟测试窗口）没有可更新的按钮
    if (error instanceof TypeError && error.message.includes("Titlebar overlay is not enabled")) {
      return;
    }
    throw error;
  }
}

/**
 * 记录主题给出的按钮符号颜色，壁纸模式隐藏按钮期间只记住，退出后再还原
 * @param window - 主窗口
 * @param symbolColor - 按钮符号的 CSS 颜色
 */
export function setMainWindowTitleBarSymbolColor(window: BrowserWindow, symbolColor: string) {
  const state = getState(window);
  state.symbolColor = symbolColor;
  if (!state.hidden) applyTitleBarOverlay(window, symbolColor);
}

/**
 * 显示或隐藏原生窗口按钮；壁纸模式下窗口铺在桌面上，右上角的关闭按钮没有用处
 * @param window - 主窗口
 * @param visible - 是否显示按钮
 */
export function setMainWindowTitleBarOverlayVisible(window: BrowserWindow, visible: boolean) {
  const state = getState(window);
  const nextHidden = !visible;
  if (state.hidden === nextHidden) return;
  state.hidden = nextHidden;
  applyTitleBarOverlay(window, nextHidden ? TRANSPARENT : state.symbolColor);
}
