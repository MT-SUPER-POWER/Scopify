"use client";

import { ChevronDown, Download, Loader2, Share2 } from "lucide-react";
import { Dialog } from "radix-ui";
import { useRef } from "react";
import { useTranslation } from "react-i18next";

import { useReceiptImage } from "@/hooks/listeningReport/useReceiptImage";
import { toAppLocale } from "@/lib/i18n";
import { getLocalizedMonthName } from "@/lib/listeningReport/dateHelpers";
import { useUserStore } from "@/store";
import type { ListeningReportPosterModalProps } from "@/types/listeningReport/components";
import { ListeningReportReceiptViewer } from "./ListeningReportReceiptViewer";

export function ListeningReportPosterModal({
  isOpen,
  onClose,
  selectedMonth,
  summary,
}: ListeningReportPosterModalProps) {
  const { t, i18n } = useTranslation();
  const locale = toAppLocale(i18n.language);
  const user = useUserStore((state) => state.user);
  const paper = useRef<HTMLDivElement>(null);
  const nickname = user?.nickname ?? t("library.listeningReport.receipt.defaultNickname");
  const monthName = selectedMonth.month
    ? getLocalizedMonthName(selectedMonth.month, locale)
    : t("library.listeningReport.currentMonth");
  const image = useReceiptImage(
    paper,
    `Scopify-${t("library.listeningReport.receipt.filePrefix")}-${selectedMonth.year}-${String(selectedMonth.month).padStart(2, "0")}.png`,
  );

  return (
    <Dialog.Root open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-200 bg-black/75 backdrop-blur-md" />
        <Dialog.Content aria-describedby={undefined} className="fixed inset-0 z-201 outline-none">
          <Dialog.Title className="sr-only">
            {t("library.listeningReport.receipt.dialogTitle", { month: monthName })}
          </Dialog.Title>
          <Dialog.Close
            aria-label={t("library.listeningReport.receipt.closePreview")}
            className="absolute top-6 left-[calc(1.5rem_+_env(titlebar-area-x,0px))] z-10 grid size-10 place-items-center rounded-full bg-black/40 text-white/80 backdrop-blur-md transition-colors [-webkit-app-region:no-drag] hover:bg-white/15 hover:text-white focus-visible:ring-2 focus-visible:ring-white/50 focus-visible:outline-hidden"
          >
            <ChevronDown className="size-5" />
          </Dialog.Close>

          <ListeningReportReceiptViewer
            nickname={nickname}
            paperRef={paper}
            selectedMonth={selectedMonth}
            summary={summary}
          >
            <button
              type="button"
              onClick={() => void image.share()}
              disabled={image.isExporting}
              className="flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-5 py-2.5 text-xs font-bold text-white backdrop-blur-md transition-colors hover:bg-white/20 disabled:cursor-wait disabled:opacity-60"
            >
              <Share2 className="size-3.5" />
              <span>{t("library.listeningReport.receipt.share")}</span>
            </button>
            <button
              type="button"
              onClick={() => void image.save()}
              disabled={image.isExporting}
              className="flex items-center gap-1.5 rounded-full bg-white px-5 py-2.5 text-xs font-black text-neutral-900 transition-transform hover:scale-105 active:scale-95 disabled:cursor-wait disabled:opacity-60"
            >
              {image.isExporting ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Download className="size-3.5" />
              )}
              <span>
                {image.isExporting
                  ? t("library.listeningReport.receipt.generating")
                  : t("library.listeningReport.receipt.save")}
              </span>
            </button>
          </ListeningReportReceiptViewer>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
