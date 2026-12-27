import { useLayoutEffect, useRef, useState } from "react";

/** CSS 直接限制可见行数。这里仅同步展开入口与键盘可访问性，不回写布局高度。 */
export function useSectionCollapse(collapsedRows: number | undefined, isOpen: boolean) {
  const contentRef = useRef<HTMLDivElement>(null);
  const [hasCollapsedOverflow, setHasCollapsedOverflow] = useState(false);

  useLayoutEffect(() => {
    const content = contentRef.current;
    if (!content || !collapsedRows) return;

    let previousColumns: number | undefined;
    const update = (resizeOnly = false) => {
      const grid = content.querySelector<HTMLElement>("[data-section-grid]");
      if (!grid || grid.clientWidth === 0) return;

      // auto-fill 保留空列。直接读取浏览器排好的列，避免重复计算 clamp 和列间距。
      const columns = getComputedStyle(grid).gridTemplateColumns.split(" ").length;
      if (resizeOnly && previousColumns === columns) return;

      const limit = columns * collapsedRows;
      const items = grid.querySelectorAll<HTMLElement>(":scope > [data-section-item]");
      const firstMoved =
        previousColumns !== undefined && previousColumns !== columns
          ? Math.min(previousColumns, columns)
          : Infinity;
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      items.forEach((item, index) => {
        const hidden = !isOpen && index >= limit;
        const revealed = item.inert && !hidden;
        if (item.inert !== hidden) item.inert = hidden;
        if (!reduceMotion && !hidden && (revealed || index >= firstMoved)) {
          item.animate?.([{ opacity: 0.78 }, { opacity: 1 }], {
            duration: 150,
            easing: "ease-out",
          });
        }
      });
      previousColumns = columns;
      setHasCollapsedOverflow(items.length > limit);
    };

    update();
    const resizeObserver = new ResizeObserver(() => update(true));
    resizeObserver.observe(content);
    const mutationObserver = new MutationObserver(() => update());
    // 快捷区防抖后才切换列数，此时外层两行的尺寸可能完全没变。
    mutationObserver.observe(content, {
      childList: true,
      subtree: true,
      attributeFilter: ["data-section-grid"],
    });
    return () => {
      resizeObserver.disconnect();
      mutationObserver.disconnect();
    };
  }, [collapsedRows, isOpen]);

  return { contentRef, hasCollapsedOverflow };
}
