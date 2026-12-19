import { Button } from "@scopify/ui/shadcn/components/button";
import { ChevronRight } from "lucide-react";
import Link from "@/components/shared/AppLink";
import { ACRYLIC_UI_STYLES } from "@/constants/acrylicUi";
import { cn } from "@/lib/utils";
import { useAcrylicUiStore } from "@/store/module/acrylicUi";
import { useAppearanceStore } from "@/store/module/appearance";
import { LyricsStyleSettingsSection } from "./LyricsStyleSettingsSection";
import { useTranslation } from "react-i18next";

import { AppearanceModeControl } from "./AppearanceModeControl";
// 首页渐变暂停使用，保留背景设置和预览，便于恢复。
// import { AppearancePreview } from "./AppearancePreview";
// import { AppearancePreviewStatus } from "./AppearancePreviewStatus";
// import { BackgroundSettingsSection } from "./BackgroundSettingsSection";
// import { HomeStylePreview } from "./HomeStylePreview";
import { MediaHeaderLayoutPicker } from "./MediaHeaderLayoutPicker";
import { SubtitlePreviewWorkspace } from "./SubtitlePreviewWorkspace";
import { SettingRow, SettingSection } from "./SettingsUI";

export function AppearanceSettingsTab() {
  const { t } = useTranslation();
  const subtitleSettings = useAppearanceStore((state) => state.lyricsPreview);
  const experimentEnabled = useAcrylicUiStore((state) => state.experimentEnabled);
  const uiStyle = useAcrylicUiStore((state) => state.uiStyle);
  const setUiStyle = useAcrylicUiStore((state) => state.setUiStyle);
  return (
    <div className="grid grid-cols-1 items-start gap-x-16 gap-y-10 lg:grid-cols-2">
      <div className="min-w-0 space-y-8">
        {/* <BackgroundSettingsSection /> */}
        <SettingSection title={t("settings.section.application")}>
          <AppearanceModeControl />
          {experimentEnabled ? (
            <>
              <SettingRow
                label={t("settings.experimental.acrylicUi.styleLabel")}
                isBeta
                sublabel={t("settings.experimental.acrylicUi.styleSublabel")}
                control={
                  <div className="inline-flex gap-1 rounded-lg bg-muted p-1 [[data-acrylic-shell=true]_&]:bg-black/[0.05] dark:[[data-acrylic-shell=true]_&]:bg-white/[0.06]">
                    {ACRYLIC_UI_STYLES.map((style) => (
                      <button
                        key={style}
                        type="button"
                        aria-pressed={uiStyle === style}
                        onClick={() => setUiStyle(style)}
                        className={cn(
                          "rounded-md px-3 py-1 text-sm font-medium transition-colors",
                          uiStyle === style
                            ? "acrylic-active-pill bg-background text-foreground shadow-sm"
                            : "text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {t(`settings.experimental.acrylicUi.style.${style}`)}
                      </button>
                    ))}
                  </div>
                }
              />
              {uiStyle === "frosted" ? (
                <SettingRow
                  label={t("settings.experimental.acrylicUi.pageTitle")}
                  isBeta
                  sublabel={t("settings.experimental.acrylicUi.configureSublabel")}
                  control={
                    <Button variant="outline" size="sm" asChild>
                      <Link href="/setting/acrylic-ui">
                        {t("settings.experimental.acrylicUi.configure")}
                        <ChevronRight />
                      </Link>
                    </Button>
                  }
                />
              ) : null}
            </>
          ) : null}
        </SettingSection>
      </div>
      <div className="min-w-0 space-y-8">
        {/* <SettingSection title={t("appearance.preview")}>
          <AppearancePreview>
            <HomeStylePreview />
          </AppearancePreview>
          <AppearancePreviewStatus />
        </SettingSection> */}
        <MediaHeaderLayoutPicker />
      </div>
      {/*歌词预览区域*/}
      <SubtitlePreviewWorkspace settings={subtitleSettings}>
        <LyricsStyleSettingsSection />
      </SubtitlePreviewWorkspace>
    </div>
  );
}
