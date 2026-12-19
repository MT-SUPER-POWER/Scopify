import { LoaderCircle, Search } from "lucide-react";

import { FoliaLyricMatchResults } from "@/components/lyrics/lyricMatch/FoliaLyricMatchResults";
import { useTranslation } from "react-i18next";

import type { FoliaLyricMatchSearchProps } from "@/types/lyrics/components";

export function FoliaLyricMatchSearch({
  candidates,
  isDaylight,
  isError,
  isLoading,
  onRetry,
  onSearch,
  onSelect,
  query,
  selectedId,
  setQuery,
  song,
  theme,
}: FoliaLyricMatchSearchProps) {
  const { t } = useTranslation();

  return (
    <section className="flex min-h-0 flex-col border-b border-[var(--st-line)] md:border-r md:border-b-0">
      <div className="shrink-0 p-4">
        <div className="mb-3.5 flex gap-4 border-b border-[var(--st-line)]">
          <span className="cursor-pointer border-b-2 border-[var(--st-accent)] px-1 pb-2 text-sm font-semibold text-[color:var(--st-accent)]">
            {t("lyrics.match.sourceNetease")}
          </span>
        </div>

        <form
          className="flex gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            onSearch(query);
          }}
        >
          <div className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl border border-[var(--st-line2)] bg-[var(--st-fill)] px-4 py-3 transition-colors focus-within:bg-[var(--st-fill2)]">
            <Search className="size-[18px] shrink-0 text-[color:var(--st-t3)]" />
            <input
              aria-label={t("lyrics.match.search")}
              className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[color:var(--st-t3)]"
              onChange={(event) => setQuery(event.currentTarget.value)}
              placeholder={t("lyrics.match.searchPlaceholder")}
              value={query}
            />
          </div>
          <button
            className="flex min-w-16 items-center justify-center rounded-2xl bg-[var(--st-accent)] px-4 text-sm font-medium text-[color:var(--st-on-accent)] transition-[filter] hover:brightness-110 disabled:opacity-45"
            disabled={isLoading || !query.trim()}
            type="submit"
          >
            {isLoading ? (
              <LoaderCircle className="size-4 animate-spin" />
            ) : (
              t("lyrics.match.search")
            )}
          </button>
        </form>
      </div>

      <div className="st-scroll min-h-0 flex-1 overflow-y-auto px-4 pb-4">
        <div className="space-y-1.5">
          <FoliaLyricMatchResults
            candidates={candidates}
            isDaylight={isDaylight}
            isError={isError}
            isLoading={isLoading}
            onRetry={onRetry}
            onSelect={onSelect}
            selectedId={selectedId}
            song={song}
            theme={theme}
          />
        </div>
      </div>
    </section>
  );
}
