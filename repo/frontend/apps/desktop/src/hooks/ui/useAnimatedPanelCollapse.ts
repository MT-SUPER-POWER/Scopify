import { type RefObject, useEffect, useRef } from "react";
import type { PanelImperativeHandle } from "react-resizable-panels";

const PANEL_TRANSITION_MS = 220;

type ExpandedPanelOptions = {
  elementRef: RefObject<HTMLDivElement | null>;
  minWidth?: number;
  minPercent?: number;
  defaultSize?: string | number;
  lastExpandedSize?: string | null;
  onBeforeCollapse?: (sizePct: number) => void;
};

function isExpandedWidthValid(sizePct: number, expanded?: ExpandedPanelOptions): boolean {
  if (sizePct <= 0) return false;
  if (expanded?.minPercent !== undefined && sizePct < expanded.minPercent - 0.1) return false;
  if (expanded?.minWidth !== undefined) {
    const groupWidth = expanded.elementRef.current?.parentElement?.getBoundingClientRect().width;
    if (groupWidth && groupWidth > 0 && (sizePct / 100) * groupWidth < expanded.minWidth - 1) {
      return false;
    }
  }
  return true;
}

/**
 * 面板刚挂载时，面板组可能还没登记它的尺寸约束，此时 collapse/expand 会抛错并让整个布局进入错误边界；
 * 失败时下一帧再试一次，仍失败就放弃（面板保持默认尺寸，下次状态变化会再同步）。
 * react-resizable-panels 在 collapse() 时会按 3 位小数取整，而 expand() 对 collapsedSize 做严格 === 比较，
 * 像素换算百分比后容易静默跳过；这里记录折叠前宽度并在展开后校验，异常时回退到上次宽度或默认尺寸。
 */
function syncCollapsed(
  panel: PanelImperativeHandle,
  collapsed: boolean,
  expanded?: ExpandedPanelOptions,
  retry = true,
): number | undefined {
  try {
    if (collapsed) {
      if (!panel.isCollapsed()) {
        const currentPct = panel.getSize().asPercentage;
        if (isExpandedWidthValid(currentPct, expanded)) {
          expanded?.onBeforeCollapse?.(currentPct);
        }
        panel.collapse();
      }
    } else {
      panel.expand();
      const nextPct = panel.getSize().asPercentage;
      if (panel.isCollapsed() || !isExpandedWidthValid(nextPct, expanded)) {
        const fallback = expanded?.lastExpandedSize ?? expanded?.defaultSize;
        if (fallback !== undefined) {
          panel.resize(fallback);
        }
      }
    }
  } catch {
    if (retry) {
      return requestAnimationFrame(() => void syncCollapsed(panel, collapsed, expanded, false));
    }
  }
  return undefined;
}

/**
 * 让可折叠的 ResizablePanel 随 `collapsed` 状态折叠/展开，同组面板一起平滑滑动。
 * 面板首次挂载时直接定位不做动画；`enabled` 为 false（面板未渲染）时重置，下次挂载重新按首次处理。
 */
export function useAnimatedPanelCollapse({
  panelRef,
  elementRef,
  collapsed,
  enabled = true,
  minExpandedWidth,
  minExpandedPercent,
  defaultExpandedSize,
}: {
  panelRef: RefObject<PanelImperativeHandle | null>;
  elementRef: RefObject<HTMLDivElement | null>;
  collapsed: boolean;
  enabled?: boolean;
  /** 展开后的最小合理宽度（px）；配合 `defaultExpandedSize` 兜底防止 expand() 静默失败后卡在窄条宽度。 */
  minExpandedWidth?: number;
  /** 展开后的最小合理宽度（%）；配合 `defaultExpandedSize` 兜底防止 expand() 静默失败后卡在窄条宽度。 */
  minExpandedPercent?: number;
  /** expand() 未能恢复到最小宽度时回退使用的默认尺寸。 */
  defaultExpandedSize?: string | number;
}) {
  const hasInitializedRef = useRef(false);
  const lastExpandedSizeRef = useRef<string | null>(null);

  useEffect(() => {
    const panel = panelRef.current;
    if (!enabled || !panel) {
      hasInitializedRef.current = false;
      return;
    }

    const expanded: ExpandedPanelOptions = {
      elementRef,
      minWidth: minExpandedWidth,
      minPercent: minExpandedPercent,
      defaultSize: defaultExpandedSize,
      lastExpandedSize: lastExpandedSizeRef.current,
      onBeforeCollapse: (sizePct) => {
        lastExpandedSizeRef.current = `${sizePct}%`;
      },
    };

    if (!hasInitializedRef.current) {
      hasInitializedRef.current = true;
      // 推迟到下一帧，等面板组登记完新挂载面板的约束
      let retryFrame: number | undefined;
      let hasSynced = false;
      const frame = requestAnimationFrame(() => {
        hasSynced = true;
        retryFrame = syncCollapsed(panel, collapsed, expanded);
      });
      return () => {
        cancelAnimationFrame(frame);
        if (retryFrame !== undefined) cancelAnimationFrame(retryFrame);
        // 还没来得及同步就被清理（如 StrictMode 重复挂载），下次仍按首次挂载处理，不做动画
        if (!hasSynced) hasInitializedRef.current = false;
      };
    }

    // 同组所有面板一起过渡：只给折叠的面板加过渡时，其余面板会瞬间跳到终值，
    // 过渡期间各面板 flex-grow 之和偏离，导致另一侧面板和主内容抖动。
    const panelElement = elementRef.current;
    const groupPanels = panelElement?.parentElement
      ? Array.from(panelElement.parentElement.children).filter(
          (child): child is HTMLElement =>
            child instanceof HTMLElement && child.hasAttribute("data-panel"),
        )
      : [];
    const shouldReduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const clearTransition = () => {
      for (const element of groupPanels) {
        element.style.transition = "";
        element.style.willChange = "";
      }
    };
    let clearTransitionTimeout: number | undefined;
    if (!shouldReduceMotion) {
      for (const element of groupPanels) {
        element.style.transition = `flex-grow ${PANEL_TRANSITION_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`;
        element.style.willChange = "flex-grow";
      }
      // 强制提交过渡起点，避免浏览器将设置 transition 与修改 flex-grow 合并成一次计算而跳过动画
      void panelElement?.offsetWidth;
      clearTransitionTimeout = window.setTimeout(clearTransition, PANEL_TRANSITION_MS + 50);
    }

    const retryFrame = syncCollapsed(panel, collapsed, expanded);

    return () => {
      if (retryFrame !== undefined) cancelAnimationFrame(retryFrame);
      if (clearTransitionTimeout !== undefined) {
        window.clearTimeout(clearTransitionTimeout);
      }
      clearTransition();
    };
  }, [
    collapsed,
    defaultExpandedSize,
    enabled,
    elementRef,
    minExpandedPercent,
    minExpandedWidth,
    panelRef,
  ]);
}
