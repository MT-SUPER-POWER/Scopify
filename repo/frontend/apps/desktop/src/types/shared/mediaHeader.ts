import type { ReactNode } from "react";

export interface ResponsiveHeaderTitleProps {
  title: string;
}

export interface HeaderDescriptionProps {
  cover?: null | string;
  description?: null | string;
  renderDialog?: (open: boolean, onOpenChange: (open: boolean) => void) => ReactNode;
  title: string;
}

export interface MediaHeaderProps extends HeaderDescriptionProps {
  children?: ReactNode;
  customCover?: ReactNode;
  label: string;
  tags?: string[];
  themeColor: string | null;
}
