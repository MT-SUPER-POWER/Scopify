import { AlertDialog as AlertDialogPrimitive } from "radix-ui";
import type * as React from "react";

import { Acrylic } from "@scopify/ui/scopify/components/acrylic";
import { AcrylicButton } from "@scopify/ui/scopify/components/acrylic-button";
import { Button } from "@scopify/ui/shadcn/components/button";
import { cn } from "@/lib/utils";

/**
 * Reusable app-level frosted-glass confirmation dialog built on `@scopify/ui`'s Acrylic primitive.
 * Reads all surface colors from `--scopify-acrylic-*` theme tokens; specialized callers may override
 * those CSS variables via `style` and `overlayStyle`.
 */
function AcrylicAlertDialog({ ...props }: React.ComponentProps<typeof AlertDialogPrimitive.Root>) {
  return <AlertDialogPrimitive.Root data-slot="acrylic-alert-dialog" {...props} />;
}

function AcrylicAlertDialogTrigger({
  ...props
}: React.ComponentProps<typeof AlertDialogPrimitive.Trigger>) {
  return <AlertDialogPrimitive.Trigger data-slot="acrylic-alert-dialog-trigger" {...props} />;
}

function AcrylicAlertDialogPortal({
  ...props
}: React.ComponentProps<typeof AlertDialogPrimitive.Portal>) {
  return <AlertDialogPrimitive.Portal data-slot="acrylic-alert-dialog-portal" {...props} />;
}

function AcrylicAlertDialogOverlay({
  className,
  ...props
}: React.ComponentProps<typeof AlertDialogPrimitive.Overlay>) {
  return (
    <AlertDialogPrimitive.Overlay
      data-slot="acrylic-alert-dialog-overlay"
      className={cn(
        "fixed inset-0 z-50 bg-acrylic-scrim data-[state=closed]:animate-out data-[state=closed]:duration-150 data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:duration-200 data-[state=open]:fade-in-0 motion-reduce:animate-none",
        className,
      )}
      {...props}
    />
  );
}

function AcrylicAlertDialogContent({
  className,
  overlayClassName,
  overlayStyle,
  overlayProps,
  size = "default",
  children,
  ...props
}: React.ComponentProps<typeof AlertDialogPrimitive.Content> & {
  overlayClassName?: string;
  overlayStyle?: React.CSSProperties;
  overlayProps?: React.ComponentProps<typeof AlertDialogPrimitive.Overlay>;
  size?: "default" | "sm";
}) {
  return (
    <AcrylicAlertDialogPortal>
      <AcrylicAlertDialogOverlay
        className={overlayClassName}
        style={overlayStyle}
        {...overlayProps}
      />
      <AlertDialogPrimitive.Content asChild {...props}>
        <Acrylic
          data-slot="acrylic-alert-dialog-content"
          data-size={size}
          elevation="modal"
          radius="panel"
          className={cn(
            "group/alert-dialog-content fixed top-1/2 left-1/2 z-50 grid w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 gap-4 p-6 outline-none data-[size=sm]:max-w-xs data-[state=closed]:animate-out data-[state=closed]:duration-150 data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-[98.5%] data-[state=open]:animate-in data-[state=open]:duration-200 data-[state=open]:fade-in-0 data-[state=open]:slide-in-from-bottom-2 data-[state=open]:zoom-in-[98.5%] motion-reduce:animate-none data-[size=default]:sm:max-w-lg",
            className,
          )}
        >
          {children}
        </Acrylic>
      </AlertDialogPrimitive.Content>
    </AcrylicAlertDialogPortal>
  );
}

function AcrylicAlertDialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="acrylic-alert-dialog-header"
      className={cn(
        "grid grid-rows-[auto_1fr] place-items-center gap-1.5 text-center sm:group-data-[size=default]/alert-dialog-content:place-items-start sm:group-data-[size=default]/alert-dialog-content:text-left",
        className,
      )}
      {...props}
    />
  );
}

function AcrylicAlertDialogFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="acrylic-alert-dialog-footer"
      className={cn(
        "flex flex-col-reverse gap-2 group-data-[size=sm]/alert-dialog-content:grid group-data-[size=sm]/alert-dialog-content:grid-cols-2 sm:flex-row sm:justify-end",
        className,
      )}
      {...props}
    />
  );
}

function AcrylicAlertDialogTitle({
  className,
  ...props
}: React.ComponentProps<typeof AlertDialogPrimitive.Title>) {
  return (
    <AlertDialogPrimitive.Title
      data-slot="acrylic-alert-dialog-title"
      className={cn("text-lg font-semibold", className)}
      {...props}
    />
  );
}

function AcrylicAlertDialogDescription({
  className,
  ...props
}: React.ComponentProps<typeof AlertDialogPrimitive.Description>) {
  return (
    <AlertDialogPrimitive.Description
      data-slot="acrylic-alert-dialog-description"
      className={cn("text-sm text-acrylic-muted-foreground", className)}
      {...props}
    />
  );
}

function AcrylicAlertDialogAction({
  className,
  variant = "default",
  size = "default",
  ...props
}: React.ComponentProps<typeof AlertDialogPrimitive.Action> &
  Pick<React.ComponentProps<typeof Button>, "variant" | "size">) {
  return (
    <Button variant={variant} size={size} asChild>
      <AlertDialogPrimitive.Action
        data-slot="acrylic-alert-dialog-action"
        className={cn(className)}
        {...props}
      />
    </Button>
  );
}

function AcrylicAlertDialogCancel({
  className,
  variant = "outline",
  size = "default",
  ...props
}: React.ComponentProps<typeof AlertDialogPrimitive.Cancel> &
  Pick<React.ComponentProps<typeof Button>, "variant" | "size">) {
  if (variant === "outline") {
    return (
      <AcrylicButton size={size} asChild>
        <AlertDialogPrimitive.Cancel
          data-slot="acrylic-alert-dialog-cancel"
          className={cn(className)}
          {...props}
        />
      </AcrylicButton>
    );
  }
  return (
    <Button variant={variant} size={size} asChild>
      <AlertDialogPrimitive.Cancel
        data-slot="acrylic-alert-dialog-cancel"
        className={cn(className)}
        {...props}
      />
    </Button>
  );
}

export {
  AcrylicAlertDialog,
  AcrylicAlertDialogAction,
  AcrylicAlertDialogCancel,
  AcrylicAlertDialogContent,
  AcrylicAlertDialogDescription,
  AcrylicAlertDialogFooter,
  AcrylicAlertDialogHeader,
  AcrylicAlertDialogOverlay,
  AcrylicAlertDialogPortal,
  AcrylicAlertDialogTitle,
  AcrylicAlertDialogTrigger,
};
