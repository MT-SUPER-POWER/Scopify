import { useTranslation } from "react-i18next";

import { cn } from "@/lib/utils";
import { useAppearanceStore } from "@/store/module/appearance";
import { SettingSection } from "./SettingsUI";
import { ThemeAssetCard } from "./ThemeAssetCard";

const PREVIEW_COVER = "/images/appearance/misty-mountains.png";

export function MediaHeaderLayoutPicker() {
  const { t } = useTranslation();
  const layout = useAppearanceStore((state) => state.mediaHeaderLayout);
  const setLayout = useAppearanceStore((state) => state.setMediaHeaderLayout);
  const title = t("appearance.mediaHeader.title");
  const options = [
    { value: "classic", name: t("appearance.mediaHeader.classic") },
    { value: "immersive", name: t("appearance.mediaHeader.immersive") },
  ] as const;

  return (
    <SettingSection title={title}>
      <div role="group" aria-label={title} className="grid grid-cols-2 gap-4">
        {options.map(({ value, name }) => {
          const immersive = value === "immersive";
          return (
            <ThemeAssetCard
              key={value}
              name={name}
              selected={layout === value}
              onSelect={() => setLayout(value)}
              preview={
                <span
                  aria-hidden
                  className="@container absolute inset-0 flex items-end gap-[6%] bg-linear-to-b from-slate-400/60 to-surface-raised p-[6%] text-content"
                >
                  <img
                    src={PREVIEW_COVER}
                    alt=""
                    className={cn(
                      "object-cover",
                      immersive
                        ? "absolute inset-y-0 right-0 h-full w-3/5 mask-[linear-gradient(to_right,transparent,black_60%)]"
                        : "aspect-square w-[34%] shrink-0 rounded-sm shadow-md",
                    )}
                  />
                  {immersive && (
                    <span className="absolute inset-0 bg-linear-to-t from-surface-raised via-surface-raised/30 to-transparent" />
                  )}
                  <span className="relative flex min-w-0 flex-col gap-[2cqw]">
                    <span className="h-[2.5cqw] w-[13cqw] rounded-full bg-current/55" />
                    <span className="truncate text-[8cqw] leading-none font-bold tracking-tight">
                      {t("appearance.preset.mist")}
                    </span>
                    <span className="h-[1.5cqw] w-[44cqw] rounded-full bg-current/40" />
                    <span className="flex items-center gap-[1.5cqw]">
                      <span className="size-[4cqw] rounded-full bg-current/70" />
                      <span className="h-[1.5cqw] w-[24cqw] rounded-full bg-current/55" />
                    </span>
                  </span>
                </span>
              }
            />
          );
        })}
      </div>
    </SettingSection>
  );
}
