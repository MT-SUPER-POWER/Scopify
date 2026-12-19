import { LoaderCircle, Music2 } from "lucide-react";

import { useTranslation } from "react-i18next";

import type { FoliaLyricMatchPreviewProps } from "@/types/lyrics/components";

export function FoliaLyricMatchPreview({
  candidate,
  isDaylight: _isDaylight,
  isError,
  isLoading,
  isPureMusic,
  onRetry,
  previewLines,
  song,
  theme: _theme,
}: FoliaLyricMatchPreviewProps) {
  const { t } = useTranslation();
  const title = candidate?.name ?? song?.name ?? t("lyrics.match.noSong");
  const artist =
    candidate?.artistNames.join(", ") ?? song?.ar.map((item) => item.name).join(", ") ?? "";
  const album = candidate?.albumName ?? song?.al.name ?? "";
  const coverUrl = candidate?.coverUrl ?? song?.al.picUrl ?? null;

  return (
    <section className="flex min-h-0 flex-col items-center justify-between overflow-hidden border-l border-[var(--st-line)] p-6 text-center">
      <div className="st-scroll flex min-h-0 w-full flex-1 flex-col items-center overflow-y-auto pr-1">
        <div className="flex size-32 min-h-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-[var(--st-pv)] text-[color:var(--st-t3)] shadow-md">
          {coverUrl ? (
            <img alt="" className="size-full object-cover" src={coverUrl} />
          ) : (
            <Music2 className="size-7" />
          )}
        </div>

        <div className="mt-4 w-full space-y-1.5 text-center">
          <h3 className="line-clamp-2 px-2 text-base leading-snug font-bold text-[color:var(--st-t1)]">
            {title}
          </h3>
          {artist ? (
            <p className="truncate text-sm font-medium text-[color:var(--st-t2)]">{artist}</p>
          ) : null}
          {album ? <p className="truncate text-xs text-[color:var(--st-t3)]">{album}</p> : null}
          <div className="flex items-center justify-center gap-2 pt-0.5">
            <span className="text-[11px] text-[color:var(--st-t2)]">{t("lyrics.tab.source")}</span>
            <span className="rounded-full bg-[var(--st-fill2)] px-2 py-0.5 text-[11px] text-[color:var(--st-accent)]">
              {t("lyrics.match.sourceNetease")}
            </span>
          </div>
        </div>
      </div>

      <div className="mt-4 flex h-28 w-full shrink-0 flex-col justify-center rounded-xl border border-[var(--st-line)] bg-[var(--st-pv)] p-4 text-left">
        {isLoading ? (
          <div className="flex flex-col items-center gap-2 text-center text-xs text-[color:var(--st-t2)]">
            <LoaderCircle className="mb-2 size-5 animate-spin" />
            <span>{t("lyrics.match.loadingPreview")}</span>
          </div>
        ) : candidate === null ? (
          <div className="flex flex-col items-center gap-2 text-center text-xs text-[color:var(--st-t2)]">
            <Music2 className="size-6" />
            <span>{t("lyrics.match.selectCandidate")}</span>
          </div>
        ) : isError ? (
          <div className="flex flex-col items-center gap-2 text-center text-xs text-[color:var(--st-t2)]">
            <span>{t("lyrics.match.previewFailed")}</span>
            <button
              type="button"
              onClick={onRetry}
              className="rounded-full border border-[var(--st-line2)] px-3 py-1 text-xs font-medium text-[color:var(--st-t1)] transition-colors hover:bg-[var(--st-fill)]"
            >
              {t("common.action.retry")}
            </button>
          </div>
        ) : isPureMusic ? (
          <div className="text-center text-sm text-[color:var(--st-t2)]">
            <span className="font-medium text-[color:var(--st-accent)]">
              {t("lyrics.match.pureMusic")}
            </span>
            <span className="ml-1">{t("lyrics.match.pureMusicHint")}</span>
          </div>
        ) : previewLines.length === 0 ? (
          <div className="flex flex-col items-center gap-2 text-center text-xs text-[color:var(--st-t2)]">
            <Music2 className="size-5" />
            <span>{t("lyrics.match.noPreview")}</span>
          </div>
        ) : (
          <div className="space-y-1.5 text-sm leading-5 text-[color:var(--st-t1)]">
            {previewLines.slice(0, 3).map((line) => (
              <p className="truncate" key={`${line.startTimeMs}-${line.text}`}>
                {line.text}
              </p>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
