import { Bell } from "lucide-react";
import { InboxPopover } from "@/components/inbox/InboxPopover";
import { useNotificationCenter } from "@/hooks/notifications/useNotificationCenter";
import { useSmartRouter } from "@/hooks/core/useSmartRouter";
import { useTranslation } from "react-i18next";

import { NotificationPanel } from "./NotificationPanel";
import { UpdateProgressRing } from "./UpdateProgressRing";
import { reportNotificationHref } from "@/lib/notifications/reportTarget";
import {
  notificationActorProfileHref,
  socialNotificationHref,
} from "@/lib/social/notificationTarget";

export function NotificationCenter() {
  const center = useNotificationCenter();
  const { t } = useTranslation();
  const router = useSmartRouter();
  const updateState = center.update.updater.state;
  const updateHint =
    updateState.status === "downloading"
      ? t("notifications.updater.downloading.description", {
          percent: Math.round(updateState.percent ?? 0),
        })
      : updateState.status === "downloaded"
        ? t("notifications.updater.downloaded.description", { version: updateState.version ?? "" })
        : undefined;
  return (
    <InboxPopover
      open={center.open}
      onOpenChange={center.setOpen}
      title={t("notifications.title")}
      description={t("notifications.subtitle")}
      trigger={
        <button
          type="button"
          aria-label={`${t("notifications.title")} · ${t("notifications.unreadCount", { count: center.unreadCount })}${updateHint ? ` · ${updateHint}` : ""}`}
          title={updateHint}
          className="acrylic-header-btn relative flex size-10 items-center justify-center rounded-full bg-background text-content-muted shadow-[0_1px_2px_rgb(0_0_0/0.04)] ring-1 ring-black/[0.07] transition-all hover:bg-background hover:text-content hover:ring-black/[0.13] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none dark:bg-surface-sunken/80 dark:shadow-none dark:ring-0 dark:hover:bg-surface-elevated dark:hover:ring-0"
        >
          <UpdateProgressRing state={updateState} />
          <span className="relative inline-flex size-4.5" aria-hidden="true">
            <Bell className="size-4.5" />
            {center.unreadCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 size-1.5 rounded-full bg-success ring-2 ring-surface" />
            )}
          </span>
        </button>
      }
    >
      <NotificationPanel
        items={center.items}
        filter={center.filter}
        unreadOnly={center.unreadOnly}
        unreadCount={center.filterUnreadCount}
        expandedId={center.expandedId}
        onFilter={center.setFilter}
        onUnreadOnly={center.setUnreadOnly}
        onExpand={center.expand}
        onRead={center.markRead}
        onReadAll={center.readAll}
        onSettings={() => {
          center.setOpen(false);
          router.push("/setting?tab=notifications");
        }}
        onSocialAction={(item) => {
          const href = socialNotificationHref(item.target);
          if (!href) return;
          center.markRead(item);
          center.setOpen(false);
          router.push(href);
        }}
        onActorOpen={(item) => {
          const href = notificationActorProfileHref(item);
          if (!href) return;
          center.markRead(item);
          center.setOpen(false);
          router.push(href);
        }}
        onReportOpen={(item) => {
          center.markRead(item);
          center.setOpen(false);
          router.push(reportNotificationHref(item));
        }}
        onUpdateAction={() => {
          center.update.markRead();
          if (center.update.updater.state.status === "downloaded") center.update.updater.install();
          else {
            center.setOpen(false);
            router.push("/setting?tab=desktop#app-updater");
          }
        }}
      />
    </InboxPopover>
  );
}
