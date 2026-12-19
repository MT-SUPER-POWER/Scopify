import { XIcon } from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import type * as React from "react";

import { Acrylic, type AcrylicProps } from "@scopify/ui/scopify/components/acrylic";
import { AcrylicButton } from "@scopify/ui/scopify/components/acrylic-button";
import { cn } from "@/lib/utils";

/**
 * Reusable app-level frosted-glass modal dialog built on `@scopify/ui`'s Acrylic primitive.
 * Reads all surface colors from `--scopify-acrylic-*` theme tokens; specialized callers may override
 * those CSS variables via `style` and `overlayStyle`.
 */
function AcrylicDialog({ ...props }: React.ComponentProps<typeof DialogPrimitive.Root>) {
  return <DialogPrimitive.Root data-slot="acrylic-dialog" {...props} />;
}

function AcrylicDialogTrigger({ ...props }: React.ComponentProps<typeof DialogPrimitive.Trigger>) {
  return <DialogPrimitive.Trigger data-slot="acrylic-dialog-trigger" {...props} />;
}

function AcrylicDialogPortal({ ...props }: React.ComponentProps<typeof DialogPrimitive.Portal>) {
  return <DialogPrimitive.Portal data-slot="acrylic-dialog-portal" {...props} />;
}

function AcrylicDialogClose({ ...props }: React.ComponentProps<typeof DialogPrimitive.Close>) {
  return <DialogPrimitive.Close data-slot="acrylic-dialog-close" {...props} />;
}

function AcrylicDialogOverlay({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Overlay>) {
  return (
    <DialogPrimitive.Overlay
      data-slot="acrylic-dialog-overlay"
      className={cn(
        "fixed inset-0 z-50 bg-acrylic-scrim data-[state=closed]:animate-out data-[state=closed]:duration-150 data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:duration-200 data-[state=open]:fade-in-0 motion-reduce:animate-none",
        className,
      )}
      {...props}
    />
  );
}

function AcrylicDialogContent({
  className,
  children,
  showCloseButton = true,
  elevation = "modal",
  radius = "panel",
  overlayClassName,
  overlayStyle,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content> &
  Pick<AcrylicProps, "elevation" | "radius"> & {
    showCloseButton?: boolean;
    overlayClassName?: string;
    overlayStyle?: React.CSSProperties;
  }) {
  return (
    <AcrylicDialogPortal>
      <AcrylicDialogOverlay className={overlayClassName} style={overlayStyle} />
      <DialogPrimitive.Content asChild {...props}>
        <Acrylic
          data-slot="acrylic-dialog-content"
          elevation={elevation}
          radius={radius}
          className={cn(
            "fixed top-1/2 left-1/2 z-50 grid w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 gap-4 p-6 outline-none data-[state=closed]:animate-out data-[state=closed]:duration-150 data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-[98.5%] data-[state=open]:animate-in data-[state=open]:duration-200 data-[state=open]:fade-in-0 data-[state=open]:slide-in-from-bottom-2 data-[state=open]:zoom-in-[98.5%] motion-reduce:animate-none sm:max-w-lg",
            className,
          )}
        >
          {children}
          {showCloseButton && (
            <DialogPrimitive.Close
              data-slot="acrylic-dialog-close"
              className="absolute top-4 right-4 rounded-full p-1 text-acrylic-muted-foreground opacity-80 transition-colors hover:bg-content/10 hover:text-acrylic-foreground hover:opacity-100 focus:ring-2 focus:ring-ring focus:outline-hidden disabled:pointer-events-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4"
            >
              <XIcon />
              <span className="sr-only">Close</span>
            </DialogPrimitive.Close>
          )}
        </Acrylic>
      </DialogPrimitive.Content>
    </AcrylicDialogPortal>
  );
}

function AcrylicDialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="acrylic-dialog-header"
      className={cn("flex flex-col gap-2 text-center sm:text-left", className)}
      {...props}
    />
  );
}

function AcrylicDialogFooter({
  className,
  showCloseButton = false,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  showCloseButton?: boolean;
}) {
  return (
    <div
      data-slot="acrylic-dialog-footer"
      className={cn("flex flex-col-reverse gap-2 sm:flex-row sm:justify-end", className)}
      {...props}
    >
      {children}
      {showCloseButton && (
        <DialogPrimitive.Close asChild>
          <AcrylicButton>Close</AcrylicButton>
        </DialogPrimitive.Close>
      )}
    </div>
  );
}

function AcrylicDialogTitle({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      data-slot="acrylic-dialog-title"
      className={cn("text-lg leading-none font-semibold", className)}
      {...props}
    />
  );
}

function AcrylicDialogDescription({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      data-slot="acrylic-dialog-description"
      className={cn("text-sm text-acrylic-muted-foreground", className)}
      {...props}
    />
  );
}

export {
  AcrylicDialog,
  AcrylicDialogClose,
  AcrylicDialogContent,
  AcrylicDialogDescription,
  AcrylicDialogFooter,
  AcrylicDialogHeader,
  AcrylicDialogOverlay,
  AcrylicDialogPortal,
  AcrylicDialogTitle,
  AcrylicDialogTrigger,
};
