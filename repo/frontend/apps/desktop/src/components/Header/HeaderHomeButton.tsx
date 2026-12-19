import Link from "@/components/shared/AppLink";
import { usePathname } from "@/lib/router/navigation";
import { PiHouseBold, PiHouseFill } from "react-icons/pi";
import { cn } from "@/lib/utils";
import { useTranslation } from "react-i18next";

/** 搜索框左侧的圆形首页入口，位于首页时显示实心图标。 */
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
        "acrylic-header-btn bg-background shadow-[0_1px_2px_rgb(0_0_0/0.04)] ring-1 ring-black/[0.07] hover:scale-105 hover:bg-background hover:ring-black/[0.13] dark:bg-surface-sunken/80 dark:shadow-none dark:ring-0 dark:hover:bg-surface-elevated dark:hover:ring-0",
        isHome ? "text-content" : "text-content-muted hover:text-content",
      )}
    >
      {isHome ? <PiHouseFill className="size-5.5" /> : <PiHouseBold className="size-5.5" />}
    </Link>
  );
}
