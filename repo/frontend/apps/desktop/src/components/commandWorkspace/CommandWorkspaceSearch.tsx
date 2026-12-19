import { ArrowUpRight, CornerDownLeft, LoaderCircle } from "lucide-react";
import { CommandWorkspaceQueryInput } from "@/components/commandWorkspace/CommandWorkspaceQueryInput";
import { CommandWorkspaceSearchResultList } from "@/components/commandWorkspace/CommandWorkspaceSearchResultList";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useCommandWorkspaceSearch } from "@/hooks/commandWorkspace/useCommandWorkspaceSearch";
import { useActiveProvider } from "@/hooks/provider/useActiveProvider";
import { getAvailableCommandWorkspaceSearchFilters } from "@/lib/commandWorkspace/search";
import type { CommandWorkspaceSearchProps } from "@/types/commandWorkspace/model";

export function CommandWorkspaceSearch(props: CommandWorkspaceSearchProps) {
  const {
    inputRef,
    filter,
    setFilter,
    query,
    setQuery,
    selectedIndex,
    setSelectedIndex,
    opensSearchPage,
    search,
    items,
    openSearchPage,
    selectItem,
    appendItem,
    insertItemNext,
  } = useCommandWorkspaceSearch(props);
  const { capabilities } = useActiveProvider();
  const categoryHint = getAvailableCommandWorkspaceSearchFilters(capabilities)
    .map((candidate) => candidate.label)
    .join("、");

  return (
    <>
      <CommandWorkspaceQueryInput
        autoFocus
        filter={filter}
        inputRef={inputRef}
        onFilterChange={(nextFilter) => {
          setFilter(nextFilter);
          setSelectedIndex(0);
        }}
        onQueryChange={(nextQuery) => {
          setQuery(nextQuery);
          setSelectedIndex(0);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setSelectedIndex((index) => (items.length ? (index + 1) % items.length : 0));
          }
          if (event.key === "ArrowUp") {
            event.preventDefault();
            setSelectedIndex((index) =>
              items.length ? (index - 1 + items.length) % items.length : 0,
            );
          }
          if (event.key === "Enter" && opensSearchPage) {
            event.preventDefault();
            openSearchPage();
            return;
          }
          if (event.key === "Enter" && items[selectedIndex]) {
            event.preventDefault();
            selectItem(items[selectedIndex]);
          }
        }}
        placeholder={`搜索${categoryHint}`}
        query={query}
      />
      <div className="mx-5 h-px bg-acrylic-border" />
      <ScrollArea
        className="h-[min(52vh,32rem)]"
        viewportClassName="[&>div]:!block [&>div]:!min-w-0 [&>div]:!w-full"
      >
        {!query.trim() ? (
          <p className="px-5 py-10 text-center text-sm text-content-muted">
            输入关键词，或用 @ 筛选{categoryHint}。
          </p>
        ) : opensSearchPage ? (
          <button
            type="button"
            onClick={openSearchPage}
            className="flex w-full items-center justify-between gap-3 px-5 py-6 text-left text-sm text-content hover:bg-content/5 focus-visible:outline-2 focus-visible:outline-ring"
          >
            <span>
              搜索{filter?.label}：{query.trim()}
            </span>
            <ArrowUpRight className="size-4 shrink-0" />
          </button>
        ) : search.loading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-content-muted">
            <LoaderCircle className="size-4 animate-spin" />
            正在搜索
          </div>
        ) : (
          <CommandWorkspaceSearchResultList
            items={items}
            selectedIndex={selectedIndex}
            onSelect={selectItem}
            onAppend={appendItem}
            onInsertNext={insertItemNext}
          />
        )}
      </ScrollArea>
      <footer className="flex items-center gap-2 border-t border-acrylic-border bg-acrylic-muted px-5 py-3 text-xs text-acrylic-muted-foreground">
        <CornerDownLeft className="size-3.5 text-acrylic-muted-foreground" />
        {opensSearchPage ? "Enter 查看搜索结果" : "Enter 播放歌曲 / 查看详情"}
        {!opensSearchPage ? <span className="ml-auto">+ 加入队列</span> : null}
      </footer>
    </>
  );
}
