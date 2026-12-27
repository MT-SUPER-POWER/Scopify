import type { MusicSearchSuggestion } from "@scopify/music-domain/search";
import { acrylicVariants } from "@scopify/ui/scopify/components/acrylic";
import { Clock, Search, X } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { HeaderAudioRecognitionButton } from "@/components/audioRecognition/HeaderAudioRecognitionButton";
import { getCommandWorkspaceSearchFilterForCategory } from "@/lib/commandWorkspace/search";
import { useSmartRouter } from "@/hooks/core/useSmartRouter";
import { useActiveProvider } from "@/hooks/provider/useActiveProvider";
import { buildSearchUrl } from "@/lib/search/searchCategory";
import { cn } from "@/lib/utils";
import { useTranslation } from "react-i18next";

import { selectIsAcrylicActive, useAcrylicUiStore } from "@/store/module/acrylicUi";
import { useSearchStore } from "@/store/module/search";
import type { SearchRecentEntry } from "@/types/search/model";
import { HighlightText, SuggestTag } from "./SearchHelper";

const CLASSIC_NAV_BTN =
  "bg-surface-sunken/75 hover:bg-surface-sunken dark:bg-surface-sunken/80 dark:hover:bg-surface-elevated";
const ACRYLIC_NAV_BTN =
  "bg-white/42 backdrop-blur-xl backdrop-saturate-[1.35] ring-1 ring-inset ring-black/[0.06] hover:bg-white/60 hover:ring-black/[0.10] dark:bg-white/[0.07] dark:ring-white/[0.08] dark:shadow-[inset_0_1px_0_rgb(255_255_255/0.07)] dark:hover:bg-white/[0.12] dark:hover:ring-white/[0.12]";
const CLASSIC_GLASS = cn(
  "bg-surface-overlay/90 backdrop-blur-2xl",
  "border border-border",
  "shadow-floating",
);
const ACRYLIC_GLASS = cn(
  acrylicVariants({ elevation: "floating", radius: "none" }),
  "border border-acrylic-border",
);

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ SEARCH COMPONENT ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export default function HeaderSearch() {
  const { t } = useTranslation();
  const isAcrylic = useAcrylicUiStore(selectIsAcrylicActive);
  const smartRouter = useSmartRouter();
  const navBtnClass = isAcrylic ? ACRYLIC_NAV_BTN : CLASSIC_NAV_BTN;
  const glassClass = isAcrylic ? ACRYLIC_GLASS : CLASSIC_GLASS;
  const itemHoverClass = isAcrylic ? "hover:bg-content/[0.07]" : "hover:bg-accent";
  const itemSelectedClass = isAcrylic ? "bg-content/[0.07]" : "bg-accent";
  const kbdClass = isAcrylic
    ? "border-acrylic-border bg-content/[0.06]"
    : "border-border bg-surface-raised/85 dark:bg-surface-elevated";
  const provider = useActiveProvider();
  const intervalRef = useRef<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);

  const addRecent = useSearchStore((s) => s.addRecent);
  const recentList = useSearchStore((s) => s.recent);
  const removeRecent = useSearchStore((s) => s.removeRecent);
  const persistedQuery = useSearchStore((s) => s.query);
  const setGlobalQuery = useSearchStore((s) => s.setQuery);
  const isSearching = useSearchStore((s) => s.isSearching);
  const placeholder = useSearchStore((s) => s.placeholder);
  const setStorePlaceholder = useSearchStore((s) => s.setPlaceholder);

  const [localValue, setLocalValue] = useState(persistedQuery || "");
  const [focused, setFocused] = useState(false);
  const [open, setOpen] = useState(false);
  const [suggests, setSuggests] = useState<MusicSearchSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [isMac, setIsMac] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);

  // 客户端检测系统，替代 node:os
  useEffect(() => {
    setIsMac(/Mac|iPod|iPhone|iPad/.test(navigator.userAgent));
  }, []);

  // 同步全局状态到本地
  useEffect(() => {
    setLocalValue(persistedQuery);
  }, [persistedQuery]);

  // 输入防抖同步到全局
  useEffect(() => {
    const t = setTimeout(() => setGlobalQuery(localValue), 300);
    return () => clearTimeout(t);
  }, [localValue, setGlobalQuery]);

  // 请求搜索建议
  useEffect(() => {
    if (!localValue.trim()) {
      setSuggests([]);
      setSelectedIndex(-1);
      return;
    }
    setLoading(true);
    const controller = new AbortController();
    const t = setTimeout(async () => {
      try {
        const next = await provider.getSearchSuggestions(localValue.trim(), controller.signal);
        if (controller.signal.aborted) return;
        setSuggests(next);
        setSelectedIndex(-1);
      } catch {
        if (controller.signal.aborted) return;
        setSuggests([]);
        setSelectedIndex(-1);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 200);
    return () => {
      clearTimeout(t);
      controller.abort();
    };
  }, [localValue, provider]);

  // 轮播默认热搜
  useEffect(() => {
    let isActive = true;
    const fetchHot = async () => {
      try {
        const hotSearches = await provider.getHotSearches();
        if (!isActive) return;
        const kws = hotSearches.map((hot) => hot.keyword);
        if (!kws.length) return;
        let idx = 0;
        if (!localValue && !isSearching) setStorePlaceholder(kws[0]);
        const iv = setInterval(() => {
          if (!localValue && !isSearching) {
            idx = (idx + 1) % kws.length;
            setStorePlaceholder(kws[idx]);
          }
        }, 10000);
        intervalRef.current = iv as unknown as number;
      } catch (e) {
        console.error(e);
      }
    };
    fetchHot();
    return () => {
      isActive = false;
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [localValue, isSearching, provider, setStorePlaceholder]);

  // 点击外部关闭下拉框
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
        setFocused(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const handleSearch = useCallback(
    (candidate?: SearchRecentEntry | string) => {
      const entry: SearchRecentEntry =
        typeof candidate === "string"
          ? { category: "All", keyword: candidate }
          : (candidate ?? { category: "All", keyword: localValue });
      const trimmed = entry.keyword.trim();
      const query = trimmed || placeholder;
      if (!query) return;
      setLocalValue(query);
      setGlobalQuery(query);
      if (trimmed) addRecent({ ...entry, keyword: query });
      setSelectedIndex(-1);
      setOpen(false);
      setFocused(false);
      inputRef.current?.blur();
      smartRouter.replace(buildSearchUrl(query, entry.category));
    },
    [localValue, placeholder, addRecent, setGlobalQuery, smartRouter],
  );

  const showRecent = !localValue && recentList.length > 0;
  const showSuggests = !!localValue && suggests.length > 0;
  const showEmpty = !!localValue && !loading && suggests.length === 0;
  const dropdownVisible = open && (showRecent || showSuggests || loading || showEmpty);
  const selectableItems = useMemo(() => {
    if (showRecent) return recentList.slice(0, 8);
    if (showSuggests) return suggests.map((item) => item.keyword);
    return [];
  }, [recentList, showRecent, showSuggests, suggests]);

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLInputElement>) => {
      if (event.key === "ArrowDown") {
        if (selectableItems.length === 0) return;
        event.preventDefault();
        setSelectedIndex((current) => (current + 1) % selectableItems.length);
        return;
      }

      if (event.key === "ArrowUp") {
        if (selectableItems.length === 0) return;
        event.preventDefault();
        setSelectedIndex((current) => (current <= 0 ? selectableItems.length - 1 : current - 1));
        return;
      }

      if (event.key === "Enter") {
        event.preventDefault();
        const selectedItem = selectableItems[selectedIndex];
        handleSearch(selectedItem);
        return;
      }

      if (event.key === "Escape") {
        setOpen(false);
        setFocused(false);
        setSelectedIndex(-1);
        inputRef.current?.blur();
      }
    },
    [handleSearch, selectableItems, selectedIndex],
  );

  return (
    <div ref={wrapperRef} className="relative flex-1">
      {/* ── 搜索输入框 ── */}
      <div
        className={cn(
          "group relative flex h-11 items-center gap-3 pr-3 pl-5 transition-all duration-200",
          !focused && !dropdownVisible && `${navBtnClass} rounded-full border border-transparent`,
          (focused || dropdownVisible) && glassClass,
          dropdownVisible
            ? isAcrylic
              ? "rounded-t-2xl rounded-b-none border-b border-acrylic-border"
              : "rounded-t-2xl rounded-b-none border-b border-border"
            : focused && "rounded-full",
        )}
      >
        <Search
          className={cn(
            "size-4 shrink-0 transition-colors",
            focused ? "text-content-muted" : "text-content-subtle group-hover:text-content-muted",
          )}
        />

        <input
          ref={inputRef}
          value={localValue}
          onChange={(e) => {
            setLocalValue(e.target.value);
            setSelectedIndex(-1);
          }}
          onFocus={() => {
            setFocused(true);
            setOpen(true);
            setSelectedIndex(-1);
          }}
          onBlur={() => {
            setTimeout(() => {
              if (!wrapperRef.current?.contains(document.activeElement)) setFocused(false);
            }, 100);
          }}
          className="min-w-0 flex-1 border-none bg-transparent text-sm font-medium text-content caret-brand transition-all outline-none placeholder:text-content-subtle"
          placeholder={placeholder}
          onKeyDown={handleKeyDown}
        />

        <div className="flex shrink-0 items-center gap-1">
          {localValue ? (
            <button
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setLocalValue("");
                setSuggests([]);
                setSelectedIndex(-1);
              }}
              className="shrink-0 rounded-full p-1 transition-colors hover:bg-accent"
            >
              <X className="size-3.5 text-content-subtle hover:text-content" />
            </button>
          ) : (
            <div
              className={cn(
                "hidden shrink-0 items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold text-content-subtle lg:flex",
                kbdClass,
              )}
            >
              <span>{isMac ? "⌘" : "Ctrl"}</span>
              <span>K</span>
            </div>
          )}

          <HeaderAudioRecognitionButton
            dividerClassName={localValue ? undefined : "hidden lg:block"}
          />
        </div>
      </div>

      {/* ── 下坠面板 ── */}
      <AnimatePresence>
        {dropdownVisible && (
          <motion.div
            initial={{ opacity: 0, y: -4, scaleY: 0.97 }}
            animate={{ opacity: 1, y: 0, scaleY: 1 }}
            exit={{ opacity: 0, y: -3, scaleY: 0.98 }}
            transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
            style={{ transformOrigin: "top" }}
            className={cn(
              "absolute inset-x-0 top-full z-50 overflow-hidden",
              glassClass,
              "space-y-1 rounded-t-none rounded-b-2xl border-t-0 p-2",
            )}
          >
            {/* 最近搜索 */}
            {showRecent && (
              <div className="space-y-0.5">
                <div className="flex items-center justify-between px-2.5 py-1">
                  <span className="text-[11px] font-semibold tracking-widest text-content-subtle uppercase">
                    {t("search.modal.recentSearches")}
                  </span>
                  <button
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => useSearchStore.getState().clearRecent()}
                    className="text-xs text-content-subtle transition-colors hover:text-content-muted"
                  >
                    {t("common.action.clearAll")}
                  </button>
                </div>
                {recentList.slice(0, 8).map((item, i) => {
                  const filter = getCommandWorkspaceSearchFilterForCategory(item.category);

                  return (
                    <motion.div
                      key={`${item.category}-${item.keyword}`}
                      initial={{ opacity: 0, x: -4 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: i * 0.02 }}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handleSearch(item)}
                      onMouseEnter={() => setSelectedIndex(i)}
                      onMouseLeave={() => setSelectedIndex(-1)}
                      className={cn(
                        "group/item relative flex cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2 transition-colors",
                        itemHoverClass,
                        selectedIndex === i && itemSelectedClass,
                      )}
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2.5">
                        <Clock className="size-4 shrink-0 text-content-subtle" />
                        <span className="truncate text-sm text-content-muted">{item.keyword}</span>
                      </div>
                      {filter ? (
                        <kbd
                          className={cn(
                            "ml-auto rounded-md border px-1.5 py-0.5 font-mono text-[11px] text-content-muted transition-opacity group-hover/item:opacity-0",
                            kbdClass,
                          )}
                        >
                          {filter.token}
                        </kbd>
                      ) : null}
                      <button
                        onMouseDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          removeRecent(item);
                        }}
                        className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-1 opacity-0 transition-all group-hover/item:opacity-100 hover:bg-surface-elevated"
                        aria-label={`移除 ${item.keyword}`}
                      >
                        <X className="size-3.5 text-content-subtle hover:text-content" />
                      </button>
                    </motion.div>
                  );
                })}
              </div>
            )}

            {/* 加载状态 */}
            {loading && (
              <div className="flex items-center justify-center py-6">
                <div className="size-4 animate-spin rounded-full border-2 border-input border-t-content-muted" />
              </div>
            )}

            {/* 建议列表 */}
            {showSuggests && (
              <div className="space-y-0.5">
                <div className="px-2.5 py-1">
                  <span className="text-[11px] font-semibold tracking-widest text-content-subtle uppercase">
                    {t("search.modal.relatedSuggestions")}
                  </span>
                </div>
                {suggests.map((item, i) => (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, x: -4 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.02 }}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleSearch(item.keyword)}
                    onMouseEnter={() => setSelectedIndex(i)}
                    onMouseLeave={() => setSelectedIndex(-1)}
                    className={cn(
                      "flex cursor-pointer items-center justify-between gap-3 rounded-lg px-2.5 py-2 transition-colors",
                      itemHoverClass,
                      selectedIndex === i && itemSelectedClass,
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Search className="size-4 shrink-0 text-content-subtle" />
                      <span className="truncate text-sm text-content">
                        <HighlightText highlights={item.highlights} />
                      </span>
                    </div>
                    <SuggestTag tag={item.tag} />
                  </motion.div>
                ))}
              </div>
            )}

            {/* 空状态 */}
            {showEmpty && (
              <div className="py-6 text-center text-sm text-content-subtle">
                No relevant content found
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
