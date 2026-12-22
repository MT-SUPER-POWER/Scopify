import { createPortal } from "react-dom";
import { BadgeCheck, X } from "lucide-react";
import { useTranslation } from "react-i18next";

import { getSizedImageUrl } from "@/lib/music/imageUrl";
import { formatNumber } from "@/lib/utils";

export interface ArtistAboutModalProps {
  open: boolean;
  onClose: () => void;
  name: string;
  avatarUrl?: string | null;
  headerImageUrl?: string | null;
  bio: string;
  isVerified?: boolean;
  listeners?: number | null;
  fansCount?: number;
}

/** 艺人详细介绍弹窗，供艺人详情页与右侧正在播放面板复用。 */
export function ArtistAboutModal({
  open,
  onClose,
  name,
  avatarUrl,
  headerImageUrl,
  bio,
  isVerified = false,
  listeners = null,
  fansCount,
}: ArtistAboutModalProps) {
  const { t } = useTranslation();

  if (!open || typeof document === "undefined") return null;

  const coverUrl = headerImageUrl || avatarUrl || "";
  const avatar = avatarUrl || headerImageUrl || "";

  return createPortal(
    <div
      className="fixed inset-0 z-100 flex animate-in items-center justify-center bg-overlay/75 p-4 backdrop-blur-md duration-200 fade-in md:p-6"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[88vh] w-full max-w-2xl animate-in flex-col overflow-hidden rounded-2xl border border-border/40 bg-surface-elevated text-content shadow-2xl duration-200 zoom-in-95"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 z-20 flex size-9 cursor-pointer items-center justify-center rounded-full bg-overlay/40 text-overlay-foreground backdrop-blur-md transition-colors hover:bg-overlay/70"
        >
          <X className="size-5" />
        </button>

        <div
          className="relative h-48 w-full shrink-0 bg-surface-raised bg-cover bg-center sm:h-56"
          style={
            coverUrl ? { backgroundImage: `url(${getSizedImageUrl(coverUrl, 1000)})` } : undefined
          }
        >
          <div className="absolute inset-0 bg-linear-to-t from-surface-elevated via-surface-elevated/60 to-transparent" />

          <div className="absolute inset-x-0 bottom-0 flex items-end gap-4 p-6">
            {avatar && (
              <div
                className="size-20 shrink-0 rounded-full border-2 border-surface-elevated bg-cover bg-center shadow-xl sm:size-24"
                style={{ backgroundImage: `url(${getSizedImageUrl(avatar, 300)})` }}
              />
            )}
            <div className="flex flex-col gap-1 pb-1">
              {isVerified && (
                <div className="flex items-center gap-1.5 text-xs font-semibold text-overlay-foreground">
                  <BadgeCheck
                    className="size-4 text-brand"
                    fill="var(--scopify-overlay-foreground)"
                  />
                  <span>{t("artist.hero.verified")}</span>
                </div>
              )}
              <h3 className="text-2xl font-black tracking-tight text-overlay-foreground sm:text-3xl">
                {name}
              </h3>
              {listeners !== null ? (
                <p className="text-xs font-medium text-overlay-foreground/80 sm:text-sm">
                  {t("artist.about.monthlyListeners", {
                    count: listeners,
                    replace: { count: formatNumber(listeners) },
                  })}
                </p>
              ) : fansCount !== undefined ? (
                <p className="text-xs font-medium text-overlay-foreground/80 sm:text-sm">
                  {t("nowPlaying.fans", {
                    count: fansCount,
                    replace: { count: fansCount.toLocaleString() },
                  })}
                </p>
              ) : null}
            </div>
          </div>
        </div>

        <div className="no-scrollbar flex-1 space-y-4 overflow-y-auto p-6">
          <h4 className="text-lg font-bold text-content">{t("artist.about.title")}</h4>
          <div className="space-y-4 text-sm leading-relaxed whitespace-pre-line text-content/90">
            {bio}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
