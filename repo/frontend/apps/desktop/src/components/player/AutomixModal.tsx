import { useId, useRef, type CSSProperties, type ReactNode } from "react";
import { X } from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { useTranslation } from "react-i18next";
import { Acrylic } from "@scopify/ui/scopify/components/acrylic";
import {
  FoliaSegments,
  FoliaSlider,
  FoliaToggle,
} from "@scopify/ui/scopify/components/folia-panel/controls";
import { useKitReducedMotion } from "@scopify/ui/scopify/components/folia-panel/motion";
import {
  FoliaPanelThemeContext,
  panelTokens,
} from "@scopify/ui/scopify/components/folia-panel/tokens";
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
} from "@scopify/ui/shadcn/components/dialog";

import { AudioEqualizerSection } from "@/components/player/AudioEqualizerSection";
import { CROSSFADE_MAX_SEC, CROSSFADE_MIN_SEC } from "@/lib/player/automix/crossfadePlanner";
import { cn } from "@/lib/utils";
import { useAutomixStore } from "@/store/module/automix";
import { useStemMixerStore } from "@/store/module/stemMixer";
import type { AutomixModalProps } from "@/types/audio/settingsDialogComponents";

function ModalRow({
  label,
  sublabel,
  control,
  labelledBy,
}: {
  label: string;
  sublabel?: string;
  control: ReactNode;
  labelledBy?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4 px-4 py-3.5">
      <div className="min-w-0 flex-1">
        <p id={labelledBy} className="text-[13px] leading-5 font-medium text-[color:var(--st-t1)]">
          {label}
        </p>
        {sublabel ? (
          <p className="mt-0.5 text-xs leading-[18px] text-[color:var(--st-t2)]">{sublabel}</p>
        ) : null}
      </div>
      <div className="shrink-0">{control}</div>
    </div>
  );
}

/** Frosted-glass Automix control sheet matching the lyrics stage's Folia panel surface. */
export function AutomixModal({
  open,
  onOpenChange,
  daylight,
  colors,
  returnFocusRef,
}: AutomixModalProps) {
  const { t } = useTranslation();
  const automix = useAutomixStore();
  const stemExperiment = useStemMixerStore((state) => state.experimentEnabled);
  const reduced = useKitReducedMotion();
  const masterLabelId = useId();
  const performanceLabelId = useId();
  const animationLabelId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const palette = colors ?? {
    primaryColor: daylight ? "#18181b" : "#f4f4f5",
    accentColor: daylight ? "#2454e8" : "#90adff",
  };
  const style = {
    ...panelTokens(daylight, palette, reduced),
    "--scopify-acrylic-surface": "var(--pn-glass)",
    "--scopify-acrylic-shadow": "var(--pn-shadow)",
    "--st-card": daylight ? "rgba(255, 255, 255, 0.62)" : "rgba(255, 255, 255, 0.06)",
    colorScheme: daylight ? "light" : "dark",
  } as CSSProperties;

  const sliderSpan = CROSSFADE_MAX_SEC - CROSSFADE_MIN_SEC;
  const sliderValue =
    sliderSpan > 0
      ? Math.min(1, Math.max(0, (automix.crossfadeMaxSec - CROSSFADE_MIN_SEC) / sliderSpan))
      : 0;
  const crossfadeText = t("settings.experimental.automix.crossfadeSec.value", {
    seconds: automix.crossfadeMaxSec,
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPortal>
        <DialogOverlay
          className="z-[2080] data-[state=closed]:duration-150 data-[state=open]:duration-200 motion-reduce:animate-none"
          style={{ backgroundColor: daylight ? "rgba(24, 18, 12, 0.24)" : "rgba(0, 0, 0, 0.36)" }}
        />
        <DialogPrimitive.Content
          asChild
          onOpenAutoFocus={(event) => {
            opener.current =
              document.activeElement instanceof HTMLElement ? document.activeElement : null;
            event.preventDefault();
            panel.current?.focus({ preventScroll: true });
          }}
          onCloseAutoFocus={(event) => {
            const target = returnFocusRef?.current ?? opener.current;
            if (!target?.isConnected) return;
            event.preventDefault();
            target.focus({ preventScroll: true });
          }}
        >
          <Acrylic
            ref={panel}
            tabIndex={-1}
            elevation="modal"
            radius="panel"
            style={style}
            className="st-window fixed top-1/2 left-1/2 z-[2081] flex max-h-[calc(100dvh-2rem)] w-[460px] max-w-[calc(100vw-2rem)] -translate-1/2 flex-col overflow-hidden text-[color:var(--st-t1)] outline-none data-[state=closed]:animate-out data-[state=closed]:duration-150 data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-[98.5%] data-[state=open]:animate-in data-[state=open]:duration-250 data-[state=open]:fade-in-0 data-[state=open]:slide-in-from-bottom-3 data-[state=open]:zoom-in-[98.5%] motion-reduce:animate-none"
          >
            <FoliaPanelThemeContext.Provider value={{ isDaylight: daylight }}>
              <header className="flex shrink-0 items-start gap-3 pt-4 pr-4 pl-6">
                <div className="min-w-0 flex-1">
                  <DialogTitle className="text-base leading-8 font-semibold">
                    {t("settings.experimental.automix.label")}
                  </DialogTitle>
                  <DialogDescription className="-mt-0.5 text-xs leading-[18px] text-[color:var(--st-t2)]">
                    {automix.enabled
                      ? t("settings.experimental.automix.statusEnabled", {
                          mode: t(`settings.experimental.automix.mode.${automix.mode}`),
                        })
                      : t("settings.experimental.automix.statusDisabled")}
                  </DialogDescription>
                </div>
                <div className="flex min-h-8 shrink-0 items-center gap-3">
                  <span
                    id={masterLabelId}
                    className="text-xs whitespace-nowrap text-[color:var(--st-t2)] max-sm:sr-only"
                  >
                    {t(automix.enabled ? "audioEqualizer.enabled" : "audioEqualizer.disabled")}
                  </span>
                  <FoliaToggle
                    checked={automix.enabled}
                    onChange={automix.setEnabled}
                    labelledBy={masterLabelId}
                  />
                </div>
                <DialogClose
                  aria-label={t("folia.ui.close")}
                  className="st-t-fast grid size-8 shrink-0 place-items-center rounded-lg text-[color:var(--st-t2)] transition-[background-color,color] hover:bg-[var(--st-fill)] hover:text-[color:var(--st-t1)]"
                >
                  <X size={16} />
                </DialogClose>
              </header>

              <div className="st-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pt-2 pb-6">
                <div
                  className={cn("st-t-move transition-opacity", !automix.enabled && "opacity-45")}
                >
                  <AudioEqualizerSection
                    title={t("settings.experimental.automix.section.playback")}
                  >
                    <div className="w-full divide-y divide-[var(--st-line)]">
                      <ModalRow
                        label={t("settings.experimental.automix.mode.label")}
                        control={
                          <FoliaSegments
                            value={automix.mode}
                            onChange={automix.setMode}
                            options={[
                              {
                                value: "automix",
                                label: t("settings.experimental.automix.mode.automix"),
                              },
                              {
                                value: "crossfade",
                                label: t("settings.experimental.automix.mode.crossfade"),
                              },
                            ]}
                          />
                        }
                      />
                      {automix.mode === "crossfade" ? (
                        <div className="px-4 py-3.5">
                          <div className="mb-2 flex items-baseline justify-between gap-3">
                            <div className="min-w-0">
                              <p className="text-[13px] leading-5 font-medium text-[color:var(--st-t1)]">
                                {t("settings.experimental.automix.crossfadeSec.label")}
                              </p>
                              <p className="mt-0.5 text-xs leading-[18px] text-[color:var(--st-t2)]">
                                {t("settings.experimental.automix.crossfadeSec.sublabel")}
                              </p>
                            </div>
                            <span className="shrink-0 text-xs text-[color:var(--st-t1)] tabular-nums">
                              {crossfadeText}
                            </span>
                          </div>
                          <FoliaSlider
                            value={sliderValue}
                            onPreview={(next) =>
                              automix.setCrossfadeMaxSec(
                                Math.round(CROSSFADE_MIN_SEC + next * sliderSpan),
                              )
                            }
                            onCommit={() => undefined}
                            label={t("settings.experimental.automix.crossfadeSec.label")}
                            valueText={crossfadeText}
                          />
                        </div>
                      ) : null}
                    </div>
                  </AudioEqualizerSection>

                  <AudioEqualizerSection title={t("settings.experimental.automix.section.effects")}>
                    <div className="w-full divide-y divide-[var(--st-line)]">
                      <ModalRow
                        labelledBy={performanceLabelId}
                        label={t("settings.experimental.automix.performance.label")}
                        sublabel={t("settings.experimental.automix.performance.sublabel")}
                        control={
                          <FoliaToggle
                            checked={automix.performance}
                            onChange={automix.setPerformance}
                            labelledBy={performanceLabelId}
                          />
                        }
                      />
                      <ModalRow
                        labelledBy={animationLabelId}
                        label={t("settings.experimental.automix.animation.label")}
                        sublabel={t("settings.experimental.automix.animation.sublabel")}
                        control={
                          <FoliaToggle
                            checked={automix.transitionAnimation}
                            onChange={automix.setTransitionAnimation}
                            labelledBy={animationLabelId}
                          />
                        }
                      />
                    </div>
                  </AudioEqualizerSection>
                </div>

                {stemExperiment ? (
                  <p className="mt-4 px-1 text-xs leading-[18px] text-[color:var(--st-t3)]">
                    {t("settings.experimental.exclusiveNote")}
                  </p>
                ) : null}
              </div>
            </FoliaPanelThemeContext.Provider>
          </Acrylic>
        </DialogPrimitive.Content>
      </DialogPortal>
    </Dialog>
  );
}
