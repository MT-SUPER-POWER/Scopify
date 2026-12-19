import { useTheme } from "@/components/providers/theme-provider";
import { useCurrentNeteaseSong } from "@/hooks/player/useCurrentNeteaseSong";
import { useResolvedAcrylicGlow } from "@/hooks/settings/useResolvedAcrylicGlow";
import { getSizedImageUrl } from "@/lib/music/imageUrl";
import { resolveCoverUrl } from "@/lib/music/resolveCoverUrl";
import { cn } from "@/lib/utils";
import { useAcrylicUiStore } from "@/store/module/acrylicUi";
import { usePlayerStore } from "@/store/module/player";

const GRAIN_DATA_URI =
  "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.82' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")";

/**
 * Six-mode ambient light engine rendered behind the theme-tinted frosted UI shell.
 * Eliminates dead black voids, supports tactile sandblasted micro-grain, optional GPU drift,
 * light/dark visibility calibration, and album-cover bloom without overriding the user's active theme base canvas.
 */
export function DashboardAmbientBackdrop() {
  const { resolvedTheme } = useTheme();
  const isLight = resolvedTheme === "light";
  const ambientGlowEnabled = useAcrylicUiStore((s) => s.ambientGlowEnabled);
  const lightStyle = useAcrylicUiStore((s) => s.lightStyle);
  const intensity = useAcrylicUiStore((s) => s.intensity);
  const saturation = useAcrylicUiStore((s) => s.saturation);
  const grainEnabled = useAcrylicUiStore((s) => s.grainEnabled);
  const motionEnabled = useAcrylicUiStore((s) => s.motionEnabled);
  const glow = useResolvedAcrylicGlow();

  const song = useCurrentNeteaseSong();
  const track = usePlayerStore((s) => s.currentTrack);
  const rawCover = song
    ? resolveCoverUrl(song.al?.picUrl, song.al?.coverUrl)
    : resolveCoverUrl(track?.album?.coverUrl ?? undefined);
  const coverSrc = getSizedImageUrl(rawCover, 128);

  const rawRatio = Math.max(0, Math.min(1, intensity / 100));
  const ratio = rawRatio === 0 ? 0 : isLight ? Math.min(1, rawRatio * 1.28 + 0.08) : rawRatio;
  const { primary, secondary, tertiary } = glow;

  const showCover = glow.isCover && Boolean(coverSrc);
  const driftA = motionEnabled ? "acrylic-ambient-drift-a" : "";
  const driftB = motionEnabled ? "acrylic-ambient-drift-b" : "";

  const coverMaskClass =
    lightStyle === "aurora"
      ? "[mask-image:linear-gradient(125deg,transparent_5%,black_32%,black_68%,transparent_95%)]"
      : lightStyle === "rim"
        ? "[mask-image:radial-gradient(ellipse_62%_56%_at_50%_50%,transparent_28%,black_96%)]"
        : lightStyle === "spotlight"
          ? "[mask-image:radial-gradient(ellipse_74%_68%_at_50%_-4%,black_0%,rgb(0_0_0/48%)_56%,transparent_100%)]"
          : lightStyle === "corners"
            ? "[mask-image:radial-gradient(circle_at_84%_16%,black_0%,transparent_58%),radial-gradient(circle_at_16%_84%,black_0%,transparent_58%)]"
            : "";

  const coverBlurClass =
    lightStyle === "wash" || lightStyle === "mesh" ? "blur-[56px]" : "blur-[68px]";

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-surface select-none"
    >
      {ambientGlowEnabled ? (
        <div
          className="absolute inset-0 transition-opacity duration-500"
          style={{ filter: `saturate(${(saturation / 100) * (isLight ? 1.15 : 1)})` }}
        >
          {showCover ? (
            <div className={cn("absolute inset-0", coverMaskClass)}>
              <img
                src={coverSrc}
                alt=""
                style={{ opacity: ratio * (lightStyle === "wash" ? 0.65 : 0.76) }}
                className={cn(
                  "absolute inset-0 size-full scale-120 transform-gpu object-cover transition-opacity duration-700 dark:brightness-90",
                  coverBlurClass,
                  driftA,
                )}
              />
            </div>
          ) : lightStyle === "mesh" ? (
            <>
              <div
                className={cn("absolute inset-0 transition-all duration-700", driftA)}
                style={{
                  opacity: ratio * 0.65,
                  background: `
                    radial-gradient(ellipse 60% 56% at 16% 20%, color-mix(in srgb, ${primary} 56%, transparent), transparent 72%),
                    radial-gradient(ellipse 58% 54% at 84% 18%, color-mix(in srgb, ${secondary} 52%, transparent), transparent 72%),
                    radial-gradient(ellipse 62% 58% at 76% 84%, color-mix(in srgb, ${tertiary} 44%, transparent), transparent 74%),
                    radial-gradient(ellipse 56% 52% at 22% 82%, color-mix(in srgb, ${secondary} 38%, transparent), transparent 72%)
                  `,
                }}
              />
              <div
                className="absolute inset-0 transition-all duration-700"
                style={{
                  opacity: ratio * 0.22,
                  background: `linear-gradient(135deg, ${primary} 0%, ${secondary} 52%, ${tertiary} 100%)`,
                }}
              />
            </>
          ) : lightStyle === "aurora" ? (
            <>
              <div
                className={cn(
                  "absolute -top-[18%] -left-[12%] h-[68%] w-[124%] -rotate-12 transform-gpu rounded-full blur-[68px] transition-all duration-700",
                  driftA,
                )}
                style={{
                  opacity: ratio * 0.52,
                  background: `linear-gradient(90deg, transparent 4%, ${primary} 30%, ${secondary} 58%, ${tertiary} 82%, transparent 96%)`,
                }}
              />
              <div
                className={cn(
                  "absolute -right-[16%] -bottom-[14%] h-[58%] w-[118%] rotate-6 transform-gpu rounded-full blur-[76px] transition-all duration-700",
                  driftB,
                )}
                style={{
                  opacity: ratio * 0.42,
                  background: `linear-gradient(90deg, transparent 6%, ${tertiary} 28%, ${secondary} 56%, ${primary} 80%, transparent 96%)`,
                }}
              />
            </>
          ) : lightStyle === "wash" ? (
            <div
              className="absolute inset-0 transition-all duration-700"
              style={{
                opacity: ratio * 0.44,
                background: `
                  radial-gradient(ellipse 80% 70% at 72% 28%, color-mix(in srgb, ${secondary} 75%, transparent), transparent 70%),
                  linear-gradient(135deg, ${primary} 0%, color-mix(in srgb, ${secondary} 80%, ${primary}) 55%, ${tertiary} 100%)
                `,
              }}
            />
          ) : lightStyle === "rim" ? (
            <div
              className={cn("absolute inset-0 transition-all duration-700", driftA)}
              style={{
                opacity: ratio * 0.72,
                background: `
                  radial-gradient(ellipse 52% 48% at 50% 0%, color-mix(in srgb, ${primary} 52%, transparent), transparent 70%),
                  radial-gradient(ellipse 48% 52% at 100% 50%, color-mix(in srgb, ${secondary} 46%, transparent), transparent 68%),
                  radial-gradient(ellipse 52% 48% at 50% 100%, color-mix(in srgb, ${tertiary} 44%, transparent), transparent 70%),
                  radial-gradient(ellipse 48% 52% at 0% 50%, color-mix(in srgb, ${secondary} 42%, transparent), transparent 68%)
                `,
              }}
            />
          ) : lightStyle === "spotlight" ? (
            <>
              <div
                className={cn("absolute inset-0 transition-all duration-700", driftA)}
                style={{
                  opacity: ratio * 0.68,
                  background: `radial-gradient(ellipse 68% 72% at 50% -10%, color-mix(in srgb, ${primary} 78%, transparent), color-mix(in srgb, ${secondary} 26%, transparent) 48%, transparent 78%)`,
                }}
              />
              <div
                className={cn("absolute inset-0 transition-all duration-700", driftB)}
                style={{
                  opacity: ratio * 0.42,
                  background: `radial-gradient(ellipse 64% 46% at 50% 106%, color-mix(in srgb, ${tertiary} 60%, transparent), transparent 72%)`,
                }}
              />
            </>
          ) : (
            <>
              <div
                className="absolute inset-0 transition-all duration-700"
                style={{
                  opacity: ratio * 0.18,
                  background: `linear-gradient(135deg, ${secondary} 0%, transparent 50%, ${primary} 100%)`,
                }}
              />
              <div
                className={cn(
                  "absolute -top-[14rem] -right-[10rem] size-[48rem] rounded-full blur-[100px] transition-all duration-700",
                  driftA,
                )}
                style={{ background: primary, opacity: ratio * 0.56 }}
              />
              <div
                className={cn(
                  "absolute -bottom-[16rem] -left-[10rem] size-[46rem] rounded-full blur-[104px] transition-all duration-700",
                  driftB,
                )}
                style={{ background: secondary, opacity: ratio * 0.48 }}
              />
            </>
          )}
        </div>
      ) : null}

      {grainEnabled ? (
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.04] mix-blend-overlay dark:opacity-[0.045]"
          style={{ backgroundImage: GRAIN_DATA_URI, backgroundSize: "180px 180px" }}
        />
      ) : null}
    </div>
  );
}
