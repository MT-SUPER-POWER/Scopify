import { Popover as PopoverPrimitive } from "radix-ui";
import type * as React from "react";

import { Acrylic, type AcrylicProps } from "@scopify/ui/scopify/components/acrylic";
import { cn } from "@/lib/utils";

/**
 * Reusable app-level frosted-glass popover built on `@scopify/ui`'s Acrylic primitive.
 * Reads all surface colors from `--scopify-acrylic-*` theme tokens.
 */
function AcrylicPopover({ ...props }: React.ComponentProps<typeof PopoverPrimitive.Root>) {
  return <PopoverPrimitive.Root data-slot="acrylic-popover" {...props} />;
}

function AcrylicPopoverTrigger({
  ...props
}: React.ComponentProps<typeof PopoverPrimitive.Trigger>) {
  return <PopoverPrimitive.Trigger data-slot="acrylic-popover-trigger" {...props} />;
}

function AcrylicPopoverAnchor({ ...props }: React.ComponentProps<typeof PopoverPrimitive.Anchor>) {
  return <PopoverPrimitive.Anchor data-slot="acrylic-popover-anchor" {...props} />;
}

function AcrylicPopoverContent({
  className,
  align = "center",
  sideOffset = 4,
  elevation = "floating",
  radius = "panel",
  children,
  ...props
}: React.ComponentProps<typeof PopoverPrimitive.Content> &
  Pick<AcrylicProps, "elevation" | "radius">) {
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Content asChild align={align} sideOffset={sideOffset} {...props}>
        <Acrylic
          data-slot="acrylic-popover-content"
          elevation={elevation}
          radius={radius}
          className={cn(
            "z-2000 w-72 origin-(--radix-popover-content-transform-origin) p-4 outline-hidden data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-[state=closed]:animate-out data-[state=closed]:duration-150 data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[state=open]:animate-in data-[state=open]:duration-200 data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 motion-reduce:animate-none",
            className,
          )}
        >
          {children}
        </Acrylic>
      </PopoverPrimitive.Content>
    </PopoverPrimitive.Portal>
  );
}

function AcrylicPopoverHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="acrylic-popover-header"
      className={cn("flex flex-col gap-1 text-sm", className)}
      {...props}
    />
  );
}

function AcrylicPopoverTitle({ className, ...props }: React.ComponentProps<"h2">) {
  return (
    <div data-slot="acrylic-popover-title" className={cn("font-medium", className)} {...props} />
  );
}

function AcrylicPopoverDescription({ className, ...props }: React.ComponentProps<"p">) {
  return (
    <p
      data-slot="acrylic-popover-description"
      className={cn("text-acrylic-muted-foreground", className)}
      {...props}
    />
  );
}

function AcrylicPopoverArrow() {
  return (
    <PopoverPrimitive.Arrow asChild width={18} height={9}>
      <span
        data-slot="acrylic-popover-arrow"
        aria-hidden="true"
        className="pointer-events-none relative block h-[9px] w-[18px]"
      >
        <span
          className="block size-full bg-acrylic backdrop-blur-[40px] backdrop-saturate-[1.3]"
          style={{
            clipPath:
              "path('M 0 0 C 3.5 0 5.5 2.5 7.6 5.8 C 8.4 7 9.6 7 10.4 5.8 C 12.5 2.5 14.5 0 18 0 Z')",
          }}
        />
        <svg
          viewBox="0 0 18 9"
          className="pointer-events-none absolute inset-0 size-full overflow-visible"
        >
          <path
            d="M 0 0.5 C 3.5 0.5 5.5 3 7.6 6.3 C 8.4 7.5 9.6 7.5 10.4 6.3 C 12.5 3 14.5 0.5 18 0.5"
            fill="none"
            stroke="var(--scopify-acrylic-border)"
            strokeWidth={1}
            strokeLinecap="round"
          />
        </svg>
      </span>
    </PopoverPrimitive.Arrow>
  );
}

export {
  AcrylicPopover,
  AcrylicPopoverAnchor,
  AcrylicPopoverArrow,
  AcrylicPopoverContent,
  AcrylicPopoverDescription,
  AcrylicPopoverHeader,
  AcrylicPopoverTitle,
  AcrylicPopoverTrigger,
};
