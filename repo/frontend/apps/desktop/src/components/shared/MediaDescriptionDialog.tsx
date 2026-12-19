import { Acrylic } from "@scopify/ui/scopify/components/acrylic";
import { X } from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import type { ReactNode } from "react";

interface MediaDescriptionDialogProps {
  children: ReactNode;
  closeLabel: string;
  header: ReactNode;
  onOpenChange: (open: boolean) => void;
  open: boolean;
}

export function MediaDescriptionDialog({
  children,
  closeLabel,
  header,
  onOpenChange,
  open,
}: MediaDescriptionDialogProps) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-acrylic-scrim backdrop-blur-md data-[state=closed]:animate-out data-[state=closed]:duration-150 data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:duration-200 data-[state=open]:fade-in-0 motion-reduce:animate-none" />
        <DialogPrimitive.Content asChild>
          <Acrylic
            elevation="modal"
            radius="panel"
            className="fixed top-1/2 left-1/2 z-50 grid h-[min(82vh,44rem)] w-[min(54rem,calc(100%-2rem))] -translate-1/2 grid-rows-[auto_minmax(0,1fr)] overflow-hidden outline-none data-[state=closed]:animate-out data-[state=closed]:duration-150 data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-[98.5%] data-[state=open]:animate-in data-[state=open]:duration-200 data-[state=open]:fade-in-0 data-[state=open]:zoom-in-[98.5%] motion-reduce:animate-none"
          >
            <DialogPrimitive.Close
              aria-label={closeLabel}
              className="absolute top-4 right-4 z-20 flex size-9 items-center justify-center rounded-full border border-content/10 bg-overlay/50 text-overlay-foreground/70 backdrop-blur-md transition-colors hover:bg-overlay/75 hover:text-overlay-foreground focus-visible:ring-2 focus-visible:ring-brand/60 focus-visible:outline-none"
            >
              <X className="size-4" />
            </DialogPrimitive.Close>
            {header}
            {children}
          </Acrylic>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
