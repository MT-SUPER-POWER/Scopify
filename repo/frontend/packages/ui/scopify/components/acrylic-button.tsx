"use client";

import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";

import { cn } from "@scopify/ui/shadcn/lib/utils";

/**
 * Theme-driven frosted-glass button primitive designed for `Acrylic` surfaces.
 * Mirrors native shadcn `Button` size and `asChild` semantics while reading all
 * surface colors from `--scopify-acrylic-*` and semantic theme tokens.
 */
const acrylicButtonVariants = cva(
  "focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 inline-flex shrink-0 items-center justify-center gap-2 rounded-xl text-sm font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-[3px] disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "border-acrylic-border bg-content/[0.05] text-acrylic-foreground hover:bg-content/[0.1] hover:text-acrylic-foreground dark:bg-content/[0.06] dark:hover:bg-content/[0.12] border shadow-none",
        ghost:
          "text-acrylic-foreground hover:bg-content/[0.08] hover:text-acrylic-foreground dark:hover:bg-content/[0.1] shadow-none",
        primary: "bg-primary text-primary-foreground hover:bg-primary/90 shadow-none",
        destructive:
          "bg-destructive hover:bg-destructive/90 focus-visible:ring-destructive/20 dark:bg-destructive/80 dark:focus-visible:ring-destructive/40 text-white shadow-none",
      },
      size: {
        default: "h-9 px-4 py-2 has-[>svg]:px-3",
        xs: "h-6 gap-1 rounded-lg px-2 text-xs has-[>svg]:px-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-8 gap-1.5 rounded-lg px-3 text-xs has-[>svg]:px-2.5",
        lg: "h-10 px-6 has-[>svg]:px-4",
        icon: "size-9",
        "icon-xs": "size-6 rounded-lg [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-8 rounded-lg",
        "icon-lg": "size-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export type AcrylicButtonProps = React.ComponentProps<"button"> &
  VariantProps<typeof acrylicButtonVariants> & {
    asChild?: boolean;
  };

function AcrylicButton({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: AcrylicButtonProps) {
  const Comp = asChild ? Slot.Root : "button";

  return (
    <Comp
      data-slot="acrylic-button"
      data-variant={variant}
      data-size={size}
      className={cn(acrylicButtonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { AcrylicButton, acrylicButtonVariants };
