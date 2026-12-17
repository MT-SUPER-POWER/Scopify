import { ChevronRight } from "lucide-react";
import Link from "@/components/shared/AppLink";
import { Button } from "@scopify/ui/shadcn/components/button";
import { formatCacheLimit, formatCacheSize } from "@/lib/cache/presentation";
import { useTranslation } from "react-i18next";

import type { CacheSummaryRowProps } from "@/types/settings/components";
import { SettingRow } from "./SettingsUI";

export function CacheSummaryRow({ label, maxSizeMB, sizeBytes }: CacheSummaryRowProps) {
  const { t } = useTranslation();

  return (
    <SettingRow
      label={label ?? t("settings.cache.usage")}
      sublabel={t("settings.cache.summary.usage", {
        used: sizeBytes === undefined ? "—" : formatCacheSize(sizeBytes),
        limit: formatCacheLimit(maxSizeMB),
      })}
      control={
        <Button variant="outline" size="sm" asChild>
          <Link href="/setting/cache">
            {t("settings.cache.manage")}
            <ChevronRight />
          </Link>
        </Button>
      }
    />
  );
}
