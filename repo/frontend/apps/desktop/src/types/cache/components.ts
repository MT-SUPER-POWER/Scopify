import type { CacheSelectionSummary } from "@/types/cache/model";

export interface CacheCheckboxProps {
  checked: boolean;
  disabled?: boolean;
  indeterminate?: boolean;
  label: string;
  labelClassName?: string;
  onCheckedChange: (checked: boolean) => void;
}

export interface CacheCleanupConfirmDialogProps {
  kindLabel?: string | null;
  isClearing: boolean;
  onClose: () => void;
  onConfirm: () => void;
  open: boolean;
  selection: CacheSelectionSummary;
}
