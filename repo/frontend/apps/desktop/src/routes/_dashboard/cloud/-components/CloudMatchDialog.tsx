import { LoaderCircle, Search } from "lucide-react";
import { Button } from "@scopify/ui/shadcn/components/button";
import {
  AcrylicDialog,
  AcrylicDialogContent,
  AcrylicDialogDescription,
  AcrylicDialogFooter,
  AcrylicDialogHeader,
  AcrylicDialogTitle,
} from "@/components/shared/AcrylicDialog";
import { Input } from "@scopify/ui/shadcn/components/input";
import { QueryFailure } from "@/components/shared/QueryFailure";
import { CLOUD_SONG_FALLBACK_COVER } from "@/constants/cloud";
import { useCloudMatchSearch } from "@/hooks/library/useCloudMatchSearch";
import { cn, formatDuration } from "@/lib/utils";
import { useTranslation } from "react-i18next";

import type { CloudMatchDialogProps } from "@/types/library/components";

export function CloudMatchDialog({ busy, onClose, onConfirm, song }: CloudMatchDialogProps) {
  const { t } = useTranslation();
  const {
    candidates,
    error,
    hasResult,
    isLoading,
    query,
    retry,
    search,
    selectedId,
    setQuery,
    setSelectedId,
  } = useCloudMatchSearch(song);

  return (
    <AcrylicDialog
      open={song !== null}
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <AcrylicDialogContent className="sm:max-w-lg" showCloseButton={!busy}>
        <AcrylicDialogHeader>
          <AcrylicDialogTitle>{t("library.cloud.match")}</AcrylicDialogTitle>
          <AcrylicDialogDescription>
            {t("library.cloud.matchHint", { name: song?.name ?? "" })}
          </AcrylicDialogDescription>
        </AcrylicDialogHeader>
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            search(query);
          }}
        >
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("library.cloud.matchPlaceholder")}
            autoFocus
          />
          <Button
            type="submit"
            variant="secondary"
            size="icon"
            aria-label={t("library.cloud.matchSearch")}
          >
            {isLoading ? <LoaderCircle className="animate-spin" /> : <Search />}
          </Button>
        </form>
        <div className="-mx-2 max-h-80 min-h-40 overflow-y-auto">
          {error && <QueryFailure compact error={error} onRetry={retry} />}
          {hasResult && !isLoading && candidates.length === 0 && (
            <p className="py-12 text-center text-sm text-content-muted">
              {t("library.cloud.matchEmpty")}
            </p>
          )}
          {candidates.map((candidate) => (
            <button
              key={candidate.id}
              type="button"
              onClick={() => setSelectedId(candidate.id)}
              className={cn(
                "flex w-full items-center gap-3 rounded-md p-2 text-left transition-colors",
                candidate.id === selectedId ? "bg-content/10" : "hover:bg-content/5",
              )}
            >
              <img
                src={
                  candidate.coverUrl
                    ? `${candidate.coverUrl}?param=80y80`
                    : CLOUD_SONG_FALLBACK_COVER
                }
                alt=""
                width={40}
                height={40}
                className="size-10 shrink-0 rounded object-cover"
              />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm text-content">{candidate.name}</span>
                <span className="truncate text-xs text-content-muted">
                  {[candidate.artistNames.join(" / "), candidate.albumName]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
              <span className="shrink-0 text-xs text-content-muted tabular-nums">
                {formatDuration(candidate.durationMs)}
              </span>
            </button>
          ))}
        </div>
        <AcrylicDialogFooter>
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            {t("common.action.cancel")}
          </Button>
          <Button
            disabled={busy || selectedId === null}
            onClick={() => selectedId !== null && onConfirm(selectedId)}
          >
            {t("library.cloud.matchConfirm")}
          </Button>
        </AcrylicDialogFooter>
      </AcrylicDialogContent>
    </AcrylicDialog>
  );
}
