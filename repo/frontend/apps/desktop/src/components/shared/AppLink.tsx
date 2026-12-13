import { forwardRef, type AnchorHTMLAttributes, type MouseEvent } from "react";
import { isInternalHref, useRouter } from "@/lib/router/navigation";

export interface AppLinkProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> {
  href: string;
  replace?: boolean;
  /** 兼容旧的 Next.js 写法，路由器不再按链接预取，也不在跳转时重置滚动。 */
  scroll?: boolean;
  prefetch?: boolean;
  onNavigate?: () => void;
}

/** 站内链接：普通点击走路由器，修饰键、外链与新窗口保持浏览器默认行为。 */
const AppLink = forwardRef<HTMLAnchorElement, AppLinkProps>(function AppLink(
  { href, replace, scroll: _scroll, prefetch: _prefetch, onNavigate, onClick, target, ...rest },
  ref,
) {
  const router = useRouter();

  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (target && target !== "_self") return;
    if (!isInternalHref(href)) return;
    event.preventDefault();
    onNavigate?.();
    if (replace) router.replace(href);
    else router.push(href);
  };

  return <a ref={ref} href={href} target={target} onClick={handleClick} {...rest} />;
});

export default AppLink;
