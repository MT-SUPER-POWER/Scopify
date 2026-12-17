import { useAppearanceStore } from "@/store/module/appearance";
import { LyricsStyleSettingsSection } from "./LyricsStyleSettingsSection";
import { useTranslation } from "react-i18next";

import { AppearancePreview } from "./AppearancePreview";
import { AppearancePreviewStatus } from "./AppearancePreviewStatus";
import { BackgroundSettingsSection } from "./BackgroundSettingsSection";
import { HomeStylePreview } from "./HomeStylePreview";
import { MediaHeaderLayoutPicker } from "./MediaHeaderLayoutPicker";
import { SubtitlePreviewWorkspace } from "./SubtitlePreviewWorkspace";
import { SettingSection } from "./SettingsUI";

export function AppearanceSettingsTab() {
  const { t } = useTranslation();
  const subtitleSettings = useAppearanceStore((state) => state.lyricsPreview);
  return (
    <div className="grid grid-cols-1 items-start gap-x-16 gap-y-10 lg:grid-cols-2">
      {/*主页渲染色背景的控制部分*/}
      <div className="min-w-0">
        <BackgroundSettingsSection />
      </div>
      <div className="min-w-0 space-y-8">
        <SettingSection title={t("appearance.preview")}>
          <AppearancePreview>
            <HomeStylePreview />
          </AppearancePreview>
          <AppearancePreviewStatus />
        </SettingSection>
        <MediaHeaderLayoutPicker />
      </div>
      {/*歌词预览区域*/}
      <SubtitlePreviewWorkspace settings={subtitleSettings}>
        <LyricsStyleSettingsSection />
      </SubtitlePreviewWorkspace>
    </div>
  );
}
