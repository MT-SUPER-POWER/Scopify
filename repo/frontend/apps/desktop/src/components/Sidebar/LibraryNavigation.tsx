import { BarChart3, Bookmark, Cloud, History, Home, Podcast, Users } from "lucide-react";
import Link from "@/components/shared/AppLink";
import { usePathname } from "@/lib/router/navigation";
import { cn } from "@/lib/utils";
import { useTranslation } from "react-i18next";

import { useActiveProvider } from "@/hooks/provider/useActiveProvider";
import type { LibraryNavigationProps, LibraryNavigationSection } from "@/types/sidebar/components";

const sections = [
  {
    title: "social.browse",
    items: [
      { href: "/", icon: Home, labelKey: "social.home", requires: "home" },
      { href: "/social", icon: Users, labelKey: "social.title", requires: "social" },
    ],
  },
  {
    title: "sidebar.library.title",
    items: [
      {
        href: "/recent",
        icon: History,
        labelKey: "sidebar.library.recentPlayback",
        requires: "history",
      },
      {
        href: "/rank",
        icon: BarChart3,
        labelKey: "sidebar.library.listeningRank",
        requires: "library.rank",
      },
      {
        href: "/podcasts",
        icon: Podcast,
        labelKey: "sidebar.library.podcasts",
        requires: "podcast",
      },
      {
        href: "/collection",
        icon: Bookmark,
        labelKey: "sidebar.library.collection",
        requires: "library.playlists",
      },
      { href: "/cloud", icon: Cloud, labelKey: "sidebar.library.cloud", requires: "cloud" },
    ],
  },
] as const satisfies readonly LibraryNavigationSection[];

export function LibraryNavigation({ isCollapsed, headerAction }: LibraryNavigationProps) {
  const pathname = usePathname();
  const { t } = useTranslation();
  const { capabilities } = useActiveProvider();
  const visibleSections = sections
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => !item.requires || capabilities.has(item.requires)),
    }))
    // The first section stays even when empty: its title row carries the sidebar menu.
    .filter((section, index) => index === 0 || section.items.length > 0);
  return (
    <nav
      className={cn(
        "flex shrink-0 flex-col",
        isCollapsed ? "gap-2 px-2 py-3" : "gap-5 px-3 pt-3 pb-5",
      )}
      aria-label={t("social.browse")}
    >
      {visibleSections.map((section, sectionIndex) => (
        <div
          key={section.title}
          className={cn("flex flex-col gap-1", isCollapsed && "items-center")}
        >
          {!isCollapsed && (
            <div className="flex h-6 items-center justify-between gap-2 pb-2 pl-2">
              <p className="text-xs font-medium text-content-subtle">{t(section.title)}</p>
              {sectionIndex === 0 && headerAction && (
                <div className="-my-2 text-muted-foreground">{headerAction}</div>
              )}
            </div>
          )}
          {section.items.map((item) => {
            const active =
              item.href === "/social"
                ? pathname.startsWith("/social") || pathname === "/profile"
                : pathname === item.href;
            const Icon = item.icon,
              label = t(item.labelKey);
            return (
              <Link
                key={item.href}
                href={item.href}
                data-track-drop-blocked
                title={label}
                aria-label={label}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center rounded-lg transition-colors",
                  isCollapsed
                    ? "size-12 justify-center"
                    : "min-w-0 gap-3 px-3 py-2.5 text-sm font-medium",
                  active
                    ? "acrylic-active-pill bg-background text-content shadow-[0_1px_2px_rgb(0_0_0/0.06)] ring-1 ring-black/[0.06] dark:bg-content/10 dark:shadow-none dark:ring-0"
                    : "text-content-muted hover:bg-black/[0.04] hover:text-content dark:hover:bg-content/5 [[data-acrylic-shell=true]_&]:hover:bg-white/24 dark:[[data-acrylic-shell=true]_&]:hover:bg-white/[0.06]",
                )}
              >
                <Icon className="size-5 shrink-0" />
                {!isCollapsed && <span className="truncate">{label}</span>}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
