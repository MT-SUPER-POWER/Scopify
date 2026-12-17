import { useLayoutEffect, useRef, useState } from "react";

export function useResponsiveHeaderTitle(title: string) {
  const elementRef = useRef<HTMLHeadingElement>(null);
  const [isOverflowing, setIsOverflowing] = useState(false);

  // 切换全文提示时，Tooltip 会重新挂载标题节点，需要重新测量并监听新节点。
  useLayoutEffect(() => {
    const element = elementRef.current;
    if (!element) return;

    // 用实际字形宽度区分中英文混排的长短标题，测量后由容器宽度控制字号。
    element.style.whiteSpace = "nowrap";
    const range = document.createRange();
    range.selectNodeContents(element);
    const fontSize = Number.parseFloat(getComputedStyle(element).fontSize);
    const widthInEm = range.getBoundingClientRect().width / fontSize;
    element.style.removeProperty("white-space");
    const isLongTitle = widthInEm > 14;
    element.toggleAttribute("data-long-title", isLongTitle);
    if (widthInEm > 0) {
      // 长标题给两行留宽度，字号上限让标签、简介和署名仍能与封面对齐。
      const size = isLongTitle ? `min(${180 / widthInEm}cqw, 3.25rem)` : `${96 / widthInEm}cqw`;
      element.style.setProperty("--title-size", size);
    } else {
      element.style.removeProperty("--title-size");
    }

    // 小数字号会让行框与字形高度取整后相差 1px，仅在真正截断时提供全文提示。
    const updateOverflow = () =>
      setIsOverflowing(
        element.scrollHeight > element.clientHeight + 1 ||
          element.scrollWidth > element.clientWidth + 1,
      );

    updateOverflow();

    const observer = new ResizeObserver(updateOverflow);
    observer.observe(element);

    return () => observer.disconnect();
  }, [title, isOverflowing]);

  return { elementRef, isOverflowing };
}
