import { FoliaStudioWindow } from "@scopify/ui/scopify/components/folia-studio/window";
import { useFoliaModalFocus } from "@/hooks/lyrics/useFoliaModalFocus";
import { LoaderCircle, RotateCcw } from "lucide-react";

import { FoliaLyricMatchPreview } from "@/components/lyrics/lyricMatch/FoliaLyricMatchPreview";
import { FoliaLyricMatchSearch } from "@/components/lyrics/lyricMatch/FoliaLyricMatchSearch";
import { useLyricMatch } from "@/hooks/lyrics/useLyricMatch";
import { useTranslation } from "react-i18next";

import type { FoliaLyricMatchDialogProps } from "@/types/lyrics/components";

export function FoliaLyricMatchDialog({ isOpen, onClose, theme }: FoliaLyricMatchDialogProps) {
  const { t } = useTranslation();
  const match = useLyricMatch(isOpen);
  const isDaylight = theme.name === "snow";

  const dialogRef = useFoliaModalFocus(isOpen, onClose);

  if (!isOpen) return null;

  return (
    <FoliaStudioWindow
      panelRef={dialogRef}
      layer={160}
      title={t("lyrics.match.title")}
      backLabel={t("common.action.cancel")}
      onClose={onClose}
      isDaylight={isDaylight}
      colors={theme}
    >
      <div className="grid min-h-0 flex-1 md:grid-cols-[minmax(0,1.6fr)_minmax(280px,1fr)]">
        <FoliaLyricMatchSearch
          candidates={match.candidates}
          isDaylight={isDaylight}
          isError={match.isSearchError}
          isLoading={match.isLoading}
          onRetry={match.retrySearch}
          onSearch={match.search}
          onSelect={match.setSelectedId}
          query={match.query}
          selectedId={match.selectedCandidate?.id ?? null}
          setQuery={match.setQuery}
          song={match.song}
          theme={theme}
        />
        <FoliaLyricMatchPreview
          candidate={match.selectedCandidate}
          isDaylight={isDaylight}
          isError={match.isPreviewError}
          isLoading={match.isPreviewLoading}
          isPureMusic={match.isPreviewPureMusic}
          onRetry={match.retryPreview}
          previewLines={match.previewLines}
          song={match.song}
          theme={theme}
        />
      </div>

      <footer className="flex justify-end gap-3 border-t border-[var(--st-line)] px-6 py-4">
        {match.override ? (
          <button
            className={`mr-auto flex items-center gap-2 rounded-lg border px-5 py-2 text-sm transition-colors disabled:opacity-40 ${
              isDaylight
                ? "border-red-500/20 bg-red-500/8 text-red-600 hover:bg-red-500/14"
                : "border-red-500/25 bg-red-500/12 text-red-400 hover:bg-red-500/20"
            }`}
            disabled={match.isApplying}
            onClick={() => void match.restoreOriginalLyrics()}
            type="button"
          >
            <RotateCcw className="size-4" />
            {t("lyrics.match.restore")}
          </button>
        ) : (
          <span />
        )}
        <button
          className="rounded-lg border border-[var(--st-line2)] bg-[var(--st-fill)] px-5 py-2 text-sm text-[color:var(--st-t1)] transition-colors hover:bg-[var(--st-fill2)]"
          onClick={onClose}
          type="button"
        >
          {t("common.action.cancel")}
        </button>
        <button
          className="flex items-center gap-2 rounded-lg bg-[var(--st-accent)] px-5 py-2 text-sm font-medium text-[color:var(--st-on-accent)] transition-[filter] hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
          disabled={!match.selectedCandidate || match.isApplying}
          onClick={() => void match.applyMatch().then((applied) => applied && onClose())}
          type="button"
        >
          {match.isApplying ? (
            <LoaderCircle className="size-4 animate-spin" />
          ) : (
            t("lyrics.match.apply")
          )}
        </button>
      </footer>
    </FoliaStudioWindow>
  );
}
