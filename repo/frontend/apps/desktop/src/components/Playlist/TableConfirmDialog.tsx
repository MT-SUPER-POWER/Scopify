import {
  AcrylicAlertDialog,
  AcrylicAlertDialogContent,
  AcrylicAlertDialogDescription,
  AcrylicAlertDialogFooter,
  AcrylicAlertDialogHeader,
  AcrylicAlertDialogTitle,
} from "@/components/shared/AcrylicAlertDialog";
import { cn } from "@/lib/utils";

export function ConfirmDialogShandCN({
  open,
  title,
  content,
  onConfirm,
  onCancel,
  confirmText = "确认",
  cancelText = "取消",
}: {
  open: boolean;
  title: string;
  content: string;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
  confirmText?: string;
  cancelText?: string;
}) {
  return (
    <AcrylicAlertDialog open={open} onOpenChange={(v) => !v && onCancel()}>
      <AcrylicAlertDialogContent
        overlayClassName="backdrop-blur-sm"
        className={cn("w-96 rounded-xl p-8", "flex flex-col")}
      >
        {/* text-center 覆盖 AcrylicAlertDialogHeader 默认的 text-left */}
        <AcrylicAlertDialogHeader className="mb-8 w-full space-y-2">
          <AcrylicAlertDialogTitle className="w-full text-center text-2xl font-bold tracking-tight text-content">
            {title}
          </AcrylicAlertDialogTitle>
          <AcrylicAlertDialogDescription className="text-sm">
            {content}
          </AcrylicAlertDialogDescription>
        </AcrylicAlertDialogHeader>

        {/* sm:flex-col 覆盖 AcrylicAlertDialogFooter 默认在宽屏变 flex-row 的行为 */}
        <AcrylicAlertDialogFooter className="flex w-full flex-col gap-4 sm:flex-col">
          <button
            type="button"
            onClick={onConfirm}
            className="w-full rounded-full bg-brand py-3.5 text-base font-bold text-brand-foreground transition-all hover:bg-brand-hover"
          >
            {confirmText}
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="w-full rounded-full border border-content-muted bg-transparent py-3.5 text-base font-bold text-content transition-all hover:border-content"
          >
            {cancelText}
          </button>
        </AcrylicAlertDialogFooter>
      </AcrylicAlertDialogContent>
    </AcrylicAlertDialog>
  );
}
