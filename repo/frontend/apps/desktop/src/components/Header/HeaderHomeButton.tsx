import Link from "@/components/shared/AppLink";
import { usePathname } from "@/lib/router/navigation";
import { PiHouseBold } from "react-icons/pi";
import { cn } from "@/lib/utils";
import { useTranslation } from "react-i18next";

/** 搜索框左侧的圆形首页入口。 */
export function HeaderHomeButton() {
  const { t } = useTranslation();
  const pathname = usePathname();
  const isHome = pathname === "/";
  const label = t("social.home");

  return (
    <Link
      href="/"
      aria-label={label}
      title={label}
      aria-current={isHome ? "page" : undefined}
      className={cn(
        "flex size-11 shrink-0 items-center justify-center rounded-full transition-all",
        "acrylic-header-btn bg-surface-sunken/75 hover:scale-105 hover:bg-surface-sunken dark:bg-surface-sunken/80 dark:hover:bg-surface-elevated",
        isHome ? "text-content" : "text-content-muted hover:text-content",
      )}
    >
      <PiHouseBold className="size-5.5" />
    </Link>
  );
}
