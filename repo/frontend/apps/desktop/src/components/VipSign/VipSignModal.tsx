import { Dialog } from "radix-ui";
import { X } from "lucide-react";
import type { CSSProperties } from "react";
import { useTranslation } from "react-i18next";

import { cn } from "@/lib/utils";
import { headerStyles } from "@/styles";
import type { VipSignModalProps } from "@/types/vipSign/components";
import { VipSignTicket } from "./VipSignTicket";

/** Typefaces of the printed ticket, read by descendants through font-(family-name:--ticket-*). */
const TICKET_FONTS = {
  "--ticket-serif": 'Georgia, "Times New Roman", "Songti SC", "Noto Serif CJK SC", SimSun, serif',
  "--ticket-mono": '"Cascadia Code", "SFMono-Regular", Consolas, monospace',
} as CSSProperties;

export function VipSignModal({ open, onClose, todayRecord }: VipSignModalProps) {
  const { t } = useTranslation();
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-200 bg-black/76 backdrop-blur-[7px]" />
        <Dialog.Content
          className="pointer-events-none fixed inset-0 z-201 flex items-center justify-center p-8 text-[#183b30] outline-none max-[650px]:p-4"
          style={TICKET_FONTS}
          aria-describedby={undefined}
          onOpenAutoFocus={(event) => event.preventDefault()}
        >
          <Dialog.Title className="sr-only">{t("vipSign.ticketTitle")}</Dialog.Title>
          <Dialog.Close
            className={cn(
              headerStyles.noDrag,
              "pointer-events-auto fixed top-14 left-6 z-202 grid size-10 cursor-pointer place-items-center rounded-full bg-white/10 text-[#f7f0e2] ring-1 ring-white/15 backdrop-blur-md transition-colors hover:bg-white/18 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#73977d]",
            )}
            aria-label={t("common.action.close")}
          >
            <X size={20} />
          </Dialog.Close>
          <div className="pointer-events-auto max-h-[calc(100dvh-112px)] w-[min(960px,calc(100vw-64px))] max-[650px]:max-h-[calc(100dvh-88px)] max-[650px]:w-full max-[650px]:overflow-x-hidden max-[650px]:overflow-y-auto [@media(max-height:650px)]:overflow-x-hidden [@media(max-height:650px)]:overflow-y-auto">
            <VipSignTicket
              key={todayRecord?.recordId ?? "today"}
              todayRecord={todayRecord}
              onClose={onClose}
            />
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
