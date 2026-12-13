import { Users } from "lucide-react";
import Image from "@/components/shared/AppImage";
import Link from "@/components/shared/AppLink";
import { formatNumber } from "@/lib/utils";
import { useUserFansGroupsQuery } from "@/hooks/fansGroup/useFansGroupQueries";
import { useTranslation } from "react-i18next";

/**
 * 个人主页“概览”标签下的乐迷团网格组件
 * 复用网格卡片规范，展示当前登录用户加入的全部歌手乐迷团
 */

/**
 * 渲染用户已加入的乐迷团网格列表
 */
export function ProfileFansGroupGrid() {
  const { t } = useTranslation();
  const query = useUserFansGroupsQuery();
  const groups = query.data ?? [];

  if (query.isLoading) {
    return (
      <div className="space-y-4">
        <h2 className="text-xl font-bold tracking-tight text-content">
          {t("social.myFansGroups")}
        </h2>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, index) => (
            <div
              key={index}
              className="flex animate-pulse flex-col items-center rounded-xl bg-surface-elevated p-4"
            >
              <div className="mb-3 size-24 rounded-full bg-surface-sunken" />
              <div className="mb-1.5 h-4 w-16 rounded bg-surface-sunken" />
              <div className="h-3 w-12 rounded bg-surface-sunken" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (groups.length === 0) {
    return (
      <div className="space-y-2">
        <h2 className="text-xl font-bold tracking-tight text-content">
          {t("social.myFansGroups")}
        </h2>
        <p className="text-sm text-content-muted">{t("social.noFansGroups")}</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold tracking-tight text-content">
          {t("social.myFansGroups")}
        </h2>
        <span className="text-xs text-content-muted">
          {t("social.joinedFansGroupsCount", { count: groups.length })}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
        {groups.map((group) => {
          const displayName = group.artistName || group.fansGroupName;
          const level = group.userLevel?.level;

          return (
            <Link
              key={group.fansGroupId}
              href={`/social?group=${group.fansGroupId}`}
              className="group flex cursor-pointer flex-col items-center rounded-xl bg-surface-elevated p-4 text-center transition-all duration-300 hover:bg-surface-overlay hover:shadow-card"
            >
              <div className="relative mb-3 size-24 transition-transform duration-300 group-hover:scale-105">
                <div className="border-surface-border size-full overflow-hidden rounded-full border-2 shadow-panel">
                  {group.headAvatarUrl ? (
                    <Image
                      src={`${group.headAvatarUrl}?param=200y200`}
                      alt={displayName}
                      width={96}
                      height={96}
                      className="size-full object-cover"
                    />
                  ) : (
                    <div className="flex size-full items-center justify-center bg-surface-sunken text-content-subtle">
                      <Users className="size-8 opacity-40" />
                    </div>
                  )}
                </div>
                {level && (
                  <span className="absolute -right-1 -bottom-1 z-10 flex items-center justify-center rounded-full border-2 border-surface-elevated bg-brand px-2 py-0.5 text-[10px] leading-none font-bold text-brand-foreground shadow-md">
                    Lv.{level}
                  </span>
                )}
              </div>

              <h3
                className="mb-1 w-full truncate text-sm font-bold text-content"
                title={displayName}
              >
                {displayName}
              </h3>
              {group.totalMembersCount ? (
                <p className="w-full truncate text-xs text-content-muted">
                  {t("social.fansGroupMembers", {
                    count: group.totalMembersCount,
                    replace: { count: formatNumber(group.totalMembersCount) },
                  })}
                </p>
              ) : group.fansGroupName ? (
                <p className="w-full truncate text-xs text-content-muted">{group.fansGroupName}</p>
              ) : null}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
