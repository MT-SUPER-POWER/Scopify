import { Check, LoaderCircle, Music2 } from "lucide-react";

import { getLyricMatchScore } from "@/lib/lyrics/match";
import { useTranslation } from "react-i18next";

import type { FoliaLyricMatchResultsProps } from "@/types/lyrics/components";

export function FoliaLyricMatchResults({
  candidates,
  isDaylight: _isDaylight,
  isError,
  isLoading,
  onRetry,
  onSelect,
  selectedId,
  song,
  theme: _theme,
}: FoliaLyricMatchResultsProps) {
  const { t } = useTranslation();

  if (isLoading) {
    return (
      <div className="flex h-40 items-center justify-center text-[color:var(--st-t2)]">
        <LoaderCircle className="size-6 animate-spin" />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="flex h-40 flex-col items-center justify-center gap-3 text-sm text-[color:var(--st-t2)]">
        <span>{t("lyrics.match.searchFailed")}</span>
        <button
          type="button"
          onClick={onRetry}
          className="rounded-full border border-[var(--st-line2)] px-3 py-1 text-xs font-medium text-[color:var(--st-t1)] transition-colors hover:bg-[var(--st-fill)]"
        >
          {t("common.action.retry")}
        </button>
      </div>
    );
  }

  if (candidates.length === 0) {
    return (
      <div className="flex h-40 flex-col items-center justify-center gap-2 text-sm text-[color:var(--st-t2)]">
        <Music2 className="size-7" />
        <span>{t("lyrics.match.noResults")}</span>
      </div>
    );
  }

  return candidates.map((candidate) => {
    const isSelected = candidate.id === selectedId;
    const score = song ? getLyricMatchScore(song, candidate) : 0;
    return (
      <button
        className={`flex w-full items-center gap-3 rounded-lg border p-3 text-left transition-colors ${
          isSelected
            ? "border-[var(--st-accent)] bg-[var(--st-fill2)]"
            : "border-[var(--st-line)] bg-[var(--st-card)] hover:border-[var(--st-line2)] hover:bg-[var(--st-fill)]"
        }`}
        key={candidate.id}
        onClick={() => onSelect(candidate.id)}
        type="button"
      >
        <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[var(--st-pv)] text-[color:var(--st-t3)]">
          {candidate.coverUrl ? (
            <img alt="" className="size-full object-cover" src={candidate.coverUrl} />
          ) : (
            <Music2 className="size-4" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate text-sm font-semibold">{candidate.name}</span>
            <span className="shrink-0 rounded-md bg-[var(--st-fill2)] px-1.5 py-0.5 font-mono text-[10px] text-[color:var(--st-accent)]">
              {score}%
            </span>
          </div>
          <div className="truncate text-xs text-[color:var(--st-t2)]">
            {[
              candidate.artistNames.join(", ") || t("common.meta.unknownArtist"),
              candidate.albumName,
            ]
              .filter(Boolean)
              .join(" · ")}
          </div>
        </div>
        {isSelected ? <Check className="size-4 shrink-0 text-[color:var(--st-accent)]" /> : null}
      </button>
    );
  });
}
