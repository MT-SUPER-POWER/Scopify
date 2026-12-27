import { useLayoutEffect, useState } from "react";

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

/** 侧栏动画期间保留原列数，宽度稳定后只切换一次。 */
export function useFluidGridColumns(
  gridNode: HTMLElement | null,
  minColumnWidth: number,
  gap: number,
): number | null {
  const [columns, setColumns] = useState<number | null>(null);

  useLayoutEffect(() => {
    if (!gridNode) return;
    const measure = (width: number) => computeAutoFillColumns(width, minColumnWidth, gap);
    const width = gridNode.getBoundingClientRect().width;
    let current = width > 0 ? measure(width) : null;
    setColumns(current);

    let timer: number | undefined;
    const observer = new ResizeObserver(([entry]) => {
      window.clearTimeout(timer);
      if (!entry || entry.contentRect.width <= 0) return;
      const next = measure(entry.contentRect.width);
      if (next === current) return;
      timer = window.setTimeout(() => {
        current = next;
        setColumns(next);
      }, 80);
    });
    observer.observe(gridNode);
    return () => {
      observer.disconnect();
      window.clearTimeout(timer);
    };
  }, [gridNode, minColumnWidth, gap]);

  return columns;
}
