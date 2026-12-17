import { useLayoutEffect, useState } from "react";

export function useElementOverflow<T extends HTMLElement>(content: string) {
  // A tooltip can replace its trigger when overflow changes. Observe the mounted node.
  const [element, setElement] = useState<T | null>(null);
  const [isOverflowing, setIsOverflowing] = useState(false);

  useLayoutEffect(() => {
    if (!element) return;

    const updateOverflow = () => {
      setIsOverflowing(
        element.scrollWidth > element.clientWidth || element.scrollHeight > element.clientHeight,
      );
    };

    updateOverflow();

    const observer = new ResizeObserver(updateOverflow);
    observer.observe(element);

    return () => observer.disconnect();
  }, [content, element]);

  return { elementRef: setElement, isOverflowing };
}
