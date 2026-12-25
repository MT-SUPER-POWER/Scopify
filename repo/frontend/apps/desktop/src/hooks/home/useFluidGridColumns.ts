import { useLayoutEffect, useRef, useState } from "react";

interface FluidGridColumnsOptions {
  minColumnWidth: number;
  gap: number;
  settleMs?: number;
  flipDurationMs?: number;
}

interface ItemSnapshot {
  rect: DOMRect;
  wasVisible: boolean;
}

const activeFlipAnimations = new WeakMap<HTMLElement, Animation>();

/**
 * 按容器宽度计算 CSS `repeat(auto-fill, minmax(minColumnWidth, 1fr))` 会放下的列数。
 * @param width - 容器当前宽度（px）
 * @param minColumnWidth - 单列最小宽度（px）
 * @param gap - 列间距（px）
 */
export function computeAutoFillColumns(width: number, minColumnWidth: number, gap: number): number {
  if (width <= 0) return 1;
  return Math.max(1, Math.floor((width + gap) / (minColumnWidth + gap)));
}

function getClipBottom(grid: HTMLElement): number {
  let cursor = grid.parentElement;
  while (cursor) {
    const overflowY = window.getComputedStyle(cursor).overflowY;
    if (overflowY === "hidden" || overflowY === "clip") {
      return cursor.getBoundingClientRect().bottom;
    }
    cursor = cursor.parentElement;
  }
  return grid.getBoundingClientRect().bottom;
}

/**
 * 在面板动画或拖拽缩放窗口时延迟提交列数变化，跳过 3→4→5 这类瞬态列数闪跳；
 * 列数落定时对 `[data-section-item]` 做仅位移的 FLIP 与淡入过渡，不拉伸方形封面。
 */
export function useFluidGridColumns(
  gridNode: HTMLElement | null,
  { minColumnWidth, gap, settleMs = 80, flipDurationMs = 240 }: FluidGridColumnsOptions,
): number | null {
  const [columns, setColumns] = useState<number | null>(null);
  const committedColsRef = useRef<number | null>(null);
  const pendingFlipRef = useRef<Map<HTMLElement, ItemSnapshot> | null>(null);

  useLayoutEffect(() => {
    if (!gridNode) return;

    const initialWidth = gridNode.getBoundingClientRect().width;
    if (initialWidth > 0) {
      const initialCols = computeAutoFillColumns(initialWidth, minColumnWidth, gap);
      committedColsRef.current = initialCols;
      setColumns(initialCols);
    }

    let settleTimer: number | undefined;
    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width ?? gridNode.getBoundingClientRect().width;
      // 隐藏态（如壁纸模式 display: none）不更新列数
      if (width <= 0) return;

      const nextCols = computeAutoFillColumns(width, minColumnWidth, gap);
      if (nextCols === committedColsRef.current) {
        if (settleTimer !== undefined) {
          window.clearTimeout(settleTimer);
          settleTimer = undefined;
        }
        return;
      }

      if (settleTimer !== undefined) window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(() => {
        settleTimer = undefined;
        const clipBottom = getClipBottom(gridNode);
        const snapshots = new Map<HTMLElement, ItemSnapshot>();
        for (const item of gridNode.querySelectorAll<HTMLElement>("[data-section-item]")) {
          const rect = item.getBoundingClientRect();
          snapshots.set(item, { rect, wasVisible: rect.top < clipBottom - 2 });
        }
        pendingFlipRef.current = snapshots;
        committedColsRef.current = nextCols;
        setColumns(nextCols);
      }, settleMs);
    });

    observer.observe(gridNode);
    return () => {
      observer.disconnect();
      if (settleTimer !== undefined) window.clearTimeout(settleTimer);
    };
  }, [gridNode, minColumnWidth, gap, settleMs]);

  useLayoutEffect(() => {
    const snapshots = pendingFlipRef.current;
    pendingFlipRef.current = null;
    if (!snapshots || !gridNode || snapshots.size === 0) return;
    if (
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      typeof HTMLElement.prototype.animate !== "function"
    ) {
      return;
    }

    const clipBottom = getClipBottom(gridNode);
    const easing = "cubic-bezier(0.22, 1, 0.36, 1)";
    for (const item of gridNode.querySelectorAll<HTMLElement>("[data-section-item]")) {
      const first = snapshots.get(item);
      if (!first) continue;
      const last = item.getBoundingClientRect();
      const isNowVisible = last.top < clipBottom - 2;

      activeFlipAnimations.get(item)?.cancel();

      let animation: Animation | null = null;
      if (first.wasVisible && isNowVisible) {
        const dx = first.rect.left - last.left;
        const dy = first.rect.top - last.top;
        if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
          animation = item.animate(
            [
              { transform: `translate3d(${dx}px, ${dy}px, 0)` },
              { transform: "translate3d(0, 0, 0)" },
            ],
            { duration: flipDurationMs, easing },
          );
        }
      } else if (!first.wasVisible && isNowVisible) {
        animation = item.animate(
          [
            { opacity: 0, transform: "translate3d(0, 8px, 0)" },
            { opacity: 1, transform: "translate3d(0, 0, 0)" },
          ],
          { duration: Math.round(flipDurationMs * 0.9), easing },
        );
      }

      if (animation) {
        activeFlipAnimations.set(item, animation);
        const clear = () => {
          if (activeFlipAnimations.get(item) === animation) {
            activeFlipAnimations.delete(item);
          }
        };
        animation.onfinish = clear;
        animation.oncancel = clear;
      }
    }
  }, [columns, gridNode, flipDurationMs]);

  return columns;
}
