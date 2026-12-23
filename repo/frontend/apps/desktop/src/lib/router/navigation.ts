import { useRouter as useTanstackRouter, useRouterState } from "@tanstack/react-router";
import { useMemo } from "react";
import { useUiStore } from "@/store/module/ui";

/**
 * 把站内相对地址解析成「路径 + 查询串 + 哈希」。
 * 路由器的查询参数一律保持为原始字符串，避免 64 位歌曲 ID 经过 JSON 解析后丢失精度。
 */
export function resolveInternalHref(href: string): string {
  const base = `${window.location.origin}${window.location.pathname}${window.location.search}`;
  const url = new URL(href, base);
  return `${url.pathname}${url.search}${url.hash}`;
}

/** 是否为应用内导航目标：以 / ? # 开头，或相对路径。 */
export function isInternalHref(href: string): boolean {
  return !/^[a-zA-Z][a-zA-Z\d+.-]*:/.test(href) && !href.startsWith("//");
}

/** 判断目标地址是否指向设置页（`/setting` 及其子路由）。 */
export function isSettingsHref(href: string): boolean {
  const normalized = href.trim();
  const pathname = (
    typeof window !== "undefined" ? resolveInternalHref(normalized) : normalized
  ).split(/[?#]/, 1)[0];
  return pathname === "/setting" || pathname.startsWith("/setting/");
}

function closeLyricsForSettingsNavigation(resolvedHref: string): void {
  if (!isSettingsHref(resolvedHref)) return;
  const ui = useUiStore.getState();
  if (ui.isLyricsOpen) ui.setIsLyricsOpen(false);
  if (ui.isCenterLyricsOpen) ui.setIsCenterLyricsOpen(false);
}

export function usePathname(): string {
  return useRouterState({ select: (state) => state.location.pathname });
}

/** 当前地址的查询参数，接口与 URLSearchParams 一致。 */
export function useSearchParams(): URLSearchParams {
  const searchStr = useRouterState({ select: (state) => state.location.searchStr });
  return useMemo(() => new URLSearchParams(searchStr), [searchStr]);
}

export interface AppRouter {
  push: (href: string) => void;
  replace: (href: string) => void;
  back: () => void;
  forward: () => void;
}

export function useRouter(): AppRouter {
  const router = useTanstackRouter();
  return useMemo<AppRouter>(
    () => ({
      push: (href) => {
        const resolved = resolveInternalHref(href);
        closeLyricsForSettingsNavigation(resolved);
        router.history.push(resolved);
      },
      replace: (href) => {
        const resolved = resolveInternalHref(href);
        closeLyricsForSettingsNavigation(resolved);
        router.history.replace(resolved);
      },
      back: () => router.history.back(),
      forward: () => router.history.forward(),
    }),
    [router],
  );
}
