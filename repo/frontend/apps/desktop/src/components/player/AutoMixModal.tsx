import { useEffect, useId, useRef, type CSSProperties } from "react";
import { Check, ChevronRight, X } from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { useTranslation } from "react-i18next";
import { Acrylic } from "@scopify/ui/scopify/components/acrylic";
import {
  FoliaGroupLine,
  FoliaPanelButton,
  FoliaPanelRow,
  FoliaSegments,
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

import { useRouter } from "@/lib/router/navigation";
import { summarizeAutoMixEnhancers } from "@/lib/settings/experimentalAudioLogic";
import { useAiModelsStore } from "@/store/module/aiModels";
import {
  AUTOMIX_CROSSFADE_PREFERENCE_OPTIONS,
  AUTOMIX_MODE_OPTIONS,
  useAutoMixStore,
} from "@/store/module/automix";
import type { AutoMixModalProps } from "@/types/audio/settingsDialogComponents";
import type { AutoMixMode, CrossfadePreference } from "@shared/contract/automix";
import type {
  NativeAudioTransitionMode,
  NativeAudioTransitionReason,
} from "@shared/contract/nativeAudio";

const MODE_LABEL_KEYS = {
  off: "audioSettings.automix.modes.off.label",
  gapless: "audioSettings.automix.modes.gapless.label",
  crossfade: "audioSettings.automix.modes.crossfade.label",
  automix: "audioSettings.automix.modes.automix.label",
} as const satisfies Record<AutoMixMode, string>;

const MODE_DESCRIPTION_KEYS = {
  off: "audioSettings.automix.modes.off.description",
  gapless: "audioSettings.automix.modes.gapless.description",
  crossfade: "audioSettings.automix.modes.crossfade.description",
  automix: "audioSettings.automix.modes.automix.description",
} as const satisfies Record<AutoMixMode, string>;

const TRANSITION_MODE_LABEL_KEYS = {
  gapless: "audioSettings.automix.modes.gapless.label",
  crossfade: "audioSettings.automix.modes.crossfade.label",
  automix: "audioSettings.automix.modes.automix.label",
} as const satisfies Record<NativeAudioTransitionMode, string>;

const PREFERENCE_LABEL_KEYS = {
  conservative: "audioSettings.automix.preferences.conservative",
  balanced: "audioSettings.automix.preferences.balanced",
  eager: "audioSettings.automix.preferences.eager",
} as const satisfies Record<CrossfadePreference, string>;

const REASON_LABEL_KEYS = {
  quiet: "audioSettings.automix.transitionReasons.quiet",
  planned: "audioSettings.automix.transitionReasons.planned",
  eof: "audioSettings.automix.transitionReasons.eof",
  deadline: "audioSettings.automix.transitionReasons.deadline",
} as const satisfies Record<NativeAudioTransitionReason, string>;

/** Folia-themed AutoMix configuration modal opened from the lyrics stage control panel. */
export function AutoMixModal({
  open,
  onOpenChange,
  daylight,
  colors,
  returnFocusRef,
}: AutoMixModalProps) {
  const { t } = useTranslation();
  const router = useRouter();
  const mode = useAutoMixStore((state) => state.mode);
  const crossfadePreference = useAutoMixStore((state) => state.crossfadePreference);
  const allowZeroModelFallback = useAutoMixStore((state) => state.allowZeroModelFallback);
  const activeTransition = useAutoMixStore((state) => state.activeTransition);
  const setMode = useAutoMixStore((state) => state.setMode);
  const setCrossfadePreference = useAutoMixStore((state) => state.setCrossfadePreference);
  const setAllowZeroModelFallback = useAutoMixStore((state) => state.setAllowZeroModelFallback);
  const modelsSnapshot = useAiModelsStore((state) => state.snapshot);
  const reduced = useKitReducedMotion();
  const toggleLabel = useId();
  const zeroModelLabel = useId();
  const panel = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const lastActiveModeRef = useRef<Exclude<AutoMixMode, "off">>("automix");

  if (mode !== "off") {
    lastActiveModeRef.current = mode;
  }

  useEffect(() => {
    if (!open) return;
    if (useAiModelsStore.getState().snapshot === null) void useAiModelsStore.getState().refresh();
  }, [open]);

  const enabled = mode !== "off";
  const showCrossfadePreference = mode === "crossfade" || mode === "automix";
  const enhancerSummary = summarizeAutoMixEnhancers(modelsSnapshot);
  const enhancersSublabel =
    enhancerSummary.readyCount > 0
      ? t("audioSettings.automix.enhancersSummary", {
          ready: enhancerSummary.readyCount,
          total: enhancerSummary.totalCount,
        })
      : t("audioSettings.automix.enhancersEmpty");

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

  const handleToggleEnabled = (nextEnabled: boolean) => {
    setMode(nextEnabled ? lastActiveModeRef.current : "off");
  };

  const handleOpenAiModels = () => {
    onOpenChange(false);
    router.push("/setting/ai-models");
  };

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
            className="st-window fixed top-1/2 left-1/2 z-[2081] flex max-h-[calc(100dvh-2rem)] w-[560px] max-w-[calc(100vw-2rem)] -translate-1/2 flex-col overflow-hidden text-[color:var(--st-t1)] outline-none data-[state=closed]:animate-out data-[state=closed]:duration-150 data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-[98.5%] data-[state=open]:animate-in data-[state=open]:duration-250 data-[state=open]:fade-in-0 data-[state=open]:slide-in-from-bottom-3 data-[state=open]:zoom-in-[98.5%] motion-reduce:animate-none"
          >
            <FoliaPanelThemeContext.Provider value={{ isDaylight: daylight }}>
              <header className="flex shrink-0 items-start gap-3 pt-4 pr-4 pl-6">
                <div className="min-w-0 flex-1">
                  <DialogTitle className="text-base leading-8 font-semibold">
                    {t("audioSettings.automix.title")}
                  </DialogTitle>
                  <DialogDescription className="-mt-0.5 text-xs leading-[18px] text-[color:var(--st-t2)]">
                    {t("audioSettings.automix.modeDescription")}
                  </DialogDescription>
                </div>
                <div className="flex min-h-8 shrink-0 items-center gap-3">
                  <span
                    id={toggleLabel}
                    className="text-xs whitespace-nowrap text-[color:var(--st-t2)] max-sm:sr-only"
                  >
                    {t(enabled ? "audioEqualizer.enabled" : "audioEqualizer.disabled")}
                  </span>
                  <FoliaToggle
                    checked={enabled}
                    onChange={handleToggleEnabled}
                    labelledBy={toggleLabel}
                  />
                </div>
                <DialogClose
                  aria-label={t("folia.ui.close")}
                  className="st-t-fast grid size-8 shrink-0 place-items-center rounded-lg text-[color:var(--st-t2)] transition-[background-color,color] hover:bg-[var(--st-fill)] hover:text-[color:var(--st-t1)]"
                >
                  <X size={16} />
                </DialogClose>
              </header>

              <div className="st-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pt-3 pb-5">
                <div className="mb-1.5 px-1 text-xs font-medium text-[color:var(--st-t2)]">
                  {t("audioSettings.automix.modeLabel")}
                </div>
                <div
                  role="radiogroup"
                  aria-label={t("audioSettings.automix.modeLabel")}
                  className="space-y-1"
                >
                  {AUTOMIX_MODE_OPTIONS.map((option) => {
                    const selected = mode === option;
                    return (
                      <button
                        key={option}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => setMode(option)}
                        className={`st-t-fast st-focus-inside flex w-full items-center gap-3 rounded-[10px] px-3 py-2.5 text-left transition-colors ${
                          selected
                            ? "bg-[var(--st-fill2)] text-[color:var(--st-t1)]"
                            : "bg-[var(--st-fill)]/60 text-[color:var(--st-t1)] hover:bg-[var(--st-fill)]"
                        }`}
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm leading-5 font-medium">
                            {t(MODE_LABEL_KEYS[option])}
                          </span>
                          <span className="mt-0.5 block text-xs leading-4 text-[color:var(--st-t3)]">
                            {t(MODE_DESCRIPTION_KEYS[option])}
                          </span>
                        </span>
                        <Check
                          size={16}
                          strokeWidth={2.5}
                          className={`st-t-move shrink-0 text-[color:var(--st-accent)] transition-[opacity,scale] ${
                            selected ? "" : "scale-50 opacity-0"
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>

                {showCrossfadePreference ? (
                  <>
                    <FoliaGroupLine />
                    <div className="px-1 py-1.5">
                      <div className="text-sm leading-5">
                        {t("audioSettings.automix.preferenceLabel")}
                      </div>
                      <div className="mb-2.5 text-xs leading-4 text-[color:var(--st-t3)]">
                        {t("audioSettings.automix.preferenceDescription")}
                      </div>
                      <FoliaSegments
                        fill
                        size="m"
                        value={crossfadePreference}
                        onChange={setCrossfadePreference}
                        options={AUTOMIX_CROSSFADE_PREFERENCE_OPTIONS.map((option) => ({
                          label: t(PREFERENCE_LABEL_KEYS[option]),
                          value: option,
                        }))}
                      />
                    </div>
                  </>
                ) : null}

                <FoliaGroupLine />

                <FoliaPanelRow
                  label={
                    <span id={zeroModelLabel}>{t("audioSettings.automix.zeroModelLabel")}</span>
                  }
                  hint={t("audioSettings.automix.zeroModelDescription")}
                >
                  <FoliaToggle
                    checked={allowZeroModelFallback}
                    onChange={setAllowZeroModelFallback}
                    labelledBy={zeroModelLabel}
                  />
                </FoliaPanelRow>

                <FoliaPanelRow
                  label={t("audioSettings.automix.enhancersLabel")}
                  hint={enhancersSublabel}
                >
                  <FoliaPanelButton onClick={handleOpenAiModels}>
                    {t("audioSettings.automix.enhancersManage")}
                    <ChevronRight size={14} />
                  </FoliaPanelButton>
                </FoliaPanelRow>

                {activeTransition ? (
                  <>
                    <FoliaGroupLine />
                    <p
                      aria-live="polite"
                      className="px-1 pt-1 text-xs text-[color:var(--st-t2)] tabular-nums"
                    >
                      {activeTransition.fadeSeconds !== null
                        ? t("audioSettings.automix.activeStatusWithFade", {
                            mode: t(TRANSITION_MODE_LABEL_KEYS[activeTransition.mode]),
                            reason: t(REASON_LABEL_KEYS[activeTransition.reason]),
                            seconds: activeTransition.fadeSeconds.toFixed(1),
                          })
                        : t("audioSettings.automix.activeStatus", {
                            mode: t(TRANSITION_MODE_LABEL_KEYS[activeTransition.mode]),
                            reason: t(REASON_LABEL_KEYS[activeTransition.reason]),
                          })}
                    </p>
                  </>
                ) : null}
              </div>
            </FoliaPanelThemeContext.Provider>
          </Acrylic>
        </DialogPrimitive.Content>
      </DialogPortal>
    </Dialog>
  );
}
