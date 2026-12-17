import { RefreshCw } from "lucide-react";
import Image from "@/components/shared/AppImage";
import { Button } from "@scopify/ui/shadcn/components/button";
import { useTranslation } from "react-i18next";

import type { QrCodePanelProps } from "@/types/auth/qqLogin";
import { LOGIN_QR_CLASS_NAME } from "./loginStyles";

/** The QR image with its expired / scanned overlays and status line, shared by both platforms. */
export function QrCodePanel({
  qrImg,
  qrStatus,
  qrStatusText,
  scanHint,
  onRefresh,
}: QrCodePanelProps) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col items-center text-center">
      <div className={`${LOGIN_QR_CLASS_NAME} relative bg-qr-surface p-3 shadow-panel`}>
        {qrImg ? (
          <Image
            src={qrImg}
            alt={t("login.qr.alt")}
            className="block size-full object-contain"
            width={192}
            height={192}
          />
        ) : (
          <div className="flex size-full animate-pulse items-center justify-center text-sm text-calendar-ink">
            {t("login.qr.generating")}
          </div>
        )}
        {qrStatus === "expired" && (
          <div
            className="absolute inset-0 flex cursor-pointer items-center justify-center rounded-2xl bg-overlay backdrop-blur-[2px]"
            onClick={onRefresh}
          >
            <Button
              variant="secondary"
              size="sm"
              className="gap-1.5 rounded-full text-xs font-bold"
            >
              <RefreshCw className="size-3" /> {t("login.qr.refresh")}
            </Button>
          </div>
        )}
        {qrStatus === "scanned" && (
          <div className="absolute inset-0 flex items-center justify-center rounded-2xl bg-media-overlay backdrop-blur-[1px]">
            <p className="px-2 text-sm font-bold text-balance text-overlay-foreground [@media(max-height:540px)]:text-xs">
              {t("login.qr.confirmOnPhone")}
            </p>
          </div>
        )}
      </div>
      <div className="mt-5 flex flex-col items-center gap-1.5">
        <p
          className={`text-sm font-bold max-[360px]:text-xs ${qrStatus === "success" ? "text-brand" : qrStatus === "expired" ? "text-danger" : "text-content"}`}
        >
          {qrStatusText}
        </p>
        <div className="flex items-center gap-1 text-xs text-content-subtle">{scanHint}</div>
      </div>
    </div>
  );
}
