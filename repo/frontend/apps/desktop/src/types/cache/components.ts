import type {
  CacheInspectItem,
  CacheManagedCategoryId,
  CacheRegistryEntryStat,
  CacheSelectionSummary,
} from "@/types/cache/model";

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

export interface CacheCategoryRowProps {
  entry: CacheRegistryEntryStat;
  label: string;
  checked: boolean;
  busy: boolean;
  deletingKey: string | null;
  isExpanded: boolean;
  onToggleExpand: (id: CacheManagedCategoryId) => void;
  onCheckedChange: (id: CacheManagedCategoryId, checked: boolean) => void;
  onDeleteItem: (item: CacheInspectItem) => void;
  onRevealItem: (key: string) => void;
}
