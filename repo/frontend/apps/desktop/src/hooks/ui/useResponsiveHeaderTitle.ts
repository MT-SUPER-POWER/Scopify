import { useLayoutEffect, useRef, useState } from "react";

export function useResponsiveHeaderTitle(title: string) {
  const elementRef = useRef<HTMLHeadingElement>(null);
  const [isOverflowing, setIsOverflowing] = useState(false);

  // 切换全文提示时，Tooltip 会重新挂载标题节点，需要重新测量并监听新节点。
  useLayoutEffect(() => {
    const element = elementRef.current;
    if (!element) return;

    const updateOverflow = () => setIsOverflowing(element.scrollWidth > element.clientWidth);

    updateOverflow();

    const observer = new ResizeObserver(updateOverflow);
    observer.observe(element);

    return () => observer.disconnect();
  }, [title, isOverflowing]);

  return { elementRef, isOverflowing };
}
