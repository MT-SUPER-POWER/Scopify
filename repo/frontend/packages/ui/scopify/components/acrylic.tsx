"use client";

import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";

import { cn } from "@scopify/ui/shadcn/lib/utils";

/**
 * Theme-driven frosted-glass surface primitive matching the Folia panel material.
 * All visual values come from `--scopify-acrylic-*` theme tokens; specialized contexts
 * (such as overlays drawn above the lyrics stage) override those CSS variables at the caller.
 */
const acrylicVariants = cva(
  "bg-acrylic text-acrylic-foreground backdrop-blur-[40px] backdrop-saturate-[1.3]",
  {
    variants: {
      elevation: {
        modal: "shadow-acrylic",
        floating: "shadow-acrylic-subtle",
        flat: "shadow-[0_0_0_1px_var(--scopify-acrylic-border)]",
        none: "",
      },
      radius: {
        panel: "rounded-[20px]",
        lg: "rounded-xl",
        md: "rounded-lg",
        full: "rounded-full",
        none: "rounded-none",
      },
    },
    defaultVariants: {
      elevation: "modal",
      radius: "panel",
    },
  },
);

export type AcrylicProps = React.ComponentProps<"div"> &
  VariantProps<typeof acrylicVariants> & {
    asChild?: boolean;
  };

function Acrylic({
  className,
  elevation = "modal",
  radius = "panel",
  asChild = false,
  ...props
}: AcrylicProps) {
  const Comp = asChild ? Slot.Root : "div";

  return (
    <Comp
      data-slot="acrylic"
      data-elevation={elevation}
      data-radius={radius}
      className={cn(acrylicVariants({ elevation, radius, className }))}
      {...props}
    />
  );
}

export { Acrylic, acrylicVariants };
