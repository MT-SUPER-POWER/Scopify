import { MessagesSquare } from "lucide-react";
import { InboxPopover } from "@/components/inbox/InboxPopover";
import { useFriendsCenter } from "@/hooks/messages/useFriendsCenter";
import { useTranslation } from "react-i18next";

import { FriendsPanel } from "./FriendsPanel";

export function FriendsCenter() {
  const center = useFriendsCenter();
  const { t } = useTranslation();
  return (
    <InboxPopover
      open={center.open}
      onOpenChange={center.setOpen}
      title={t("privateMessages.title")}
      alignOffset={-32}
      trigger={
        <button
          type="button"
          aria-label={`${t("privateMessages.title")} · ${t("privateMessages.unread", { count: center.unreadCount })}`}
          className="acrylic-header-btn hidden size-10 items-center justify-center rounded-full bg-background text-content-muted shadow-[0_1px_2px_rgb(0_0_0/0.04)] ring-1 ring-black/[0.07] transition-all hover:bg-background hover:text-content hover:ring-black/[0.13] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:flex dark:bg-surface-sunken/80 dark:shadow-none dark:ring-0 dark:hover:bg-surface-elevated dark:hover:ring-0"
        >
          <span className="relative inline-flex size-4.5" aria-hidden="true">
            <MessagesSquare className="size-4.5" />
            {center.unreadCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 size-1.5 rounded-full bg-success ring-2 ring-surface" />
            )}
          </span>
        </button>
      }
    >
      <FriendsPanel {...center} />
    </InboxPopover>
  );
}
