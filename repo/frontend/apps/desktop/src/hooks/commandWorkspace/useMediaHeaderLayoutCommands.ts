import { Columns2, Image as ImageIcon } from "lucide-react";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useAppearanceStore } from "@/store/module/appearance";

const HEADER_KEYWORDS =
  "头图 頭圖 頂圖 封面布局 切换封面 切换头图 歌单封面 歌單封面 专辑封面 專輯封面 外观 外觀 设置 設定 playlist album header cover layout";

const HEADER_LAYOUTS = [
  {
    value: "classic",
    icon: Columns2,
    labelKey: "appearance.mediaHeader.classic",
    summaryKey: "appearance.mediaHeader.classicDescription",
    keywords:
      "经典分栏 經典分欄 单独封面 單獨封面 独立封面 獨立封面 分开 分開 并排 並排 classic side by side split",
  },
  {
    value: "immersive",
    icon: ImageIcon,
    labelKey: "appearance.mediaHeader.immersive",
    summaryKey: "appearance.mediaHeader.immersiveDescription",
    keywords: "一体式大图 一體式大圖 一体化封面 一體化封面 沉浸 immersive full width banner",
  },
] as const;

export function useMediaHeaderLayoutCommands() {
  const { t } = useTranslation();
  const layout = useAppearanceStore((state) => state.mediaHeaderLayout);
  const setLayout = useAppearanceStore((state) => state.setMediaHeaderLayout);

  return useMemo(
    () =>
      HEADER_LAYOUTS.map(({ value, icon, labelKey, summaryKey, keywords }) => ({
        id: `setting:media-header:${value}`,
        icon,
        label: `${t("appearance.mediaHeader.title")} · ${t(labelKey)}`,
        summary: t(summaryKey),
        keywords: `${HEADER_KEYWORDS} ${keywords}`,
        active: layout === value,
        action: () => setLayout(value),
      })),
    [layout, setLayout, t],
  );
}
