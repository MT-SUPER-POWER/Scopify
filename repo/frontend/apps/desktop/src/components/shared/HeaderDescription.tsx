import { Music2 } from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { MediaDescriptionDialog } from "@/components/shared/MediaDescriptionDialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { HeaderDescriptionProps } from "@/types/shared/mediaHeader";

export function HeaderDescription({
  cover,
  description,
  renderDialog,
  title,
}: HeaderDescriptionProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const content = description?.trim();

  if (!content) return null;

  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="dialog"
        className="group block max-w-xl min-w-0 cursor-pointer rounded-md text-left focus-visible:ring-2 focus-visible:ring-brand/50 focus-visible:outline-none"
        onClick={(event) => {
          event.stopPropagation();
          setOpen(true);
        }}
        onDoubleClick={(event) => event.stopPropagation()}
      >
        <span className="line-clamp-2 text-sm leading-5 font-normal text-content/75 transition-colors group-hover:text-content">
          {content}
        </span>
      </button>
      {renderDialog ? (
        renderDialog(open, setOpen)
      ) : (
        <MediaDescriptionDialog
          closeLabel={t("common.action.close")}
          header={
            <div className="relative shrink-0 overflow-hidden border-b border-border">
              {cover && (
                <img
                  aria-hidden="true"
                  src={cover}
                  alt=""
                  className="absolute inset-0 size-full scale-110 object-cover opacity-45 blur-2xl"
                />
              )}
              <div className="absolute inset-0 bg-linear-to-r from-overlay via-overlay/75 to-overlay" />
              <div className="absolute inset-0 bg-linear-to-t from-surface-overlay via-transparent to-overlay/20" />

              <div className="relative flex items-end gap-5 px-5 pt-14 pb-6 sm:gap-7 sm:px-8 sm:pt-16 sm:pb-8">
                <div className="size-28 shrink-0 overflow-hidden rounded-xl bg-content/5 shadow-floating ring-1 ring-content/10 sm:size-36">
                  {cover ? (
                    <img src={cover} alt={title} className="size-full object-cover" />
                  ) : (
                    <div className="flex size-full items-center justify-center text-overlay-foreground/25">
                      <Music2 className="size-10" />
                    </div>
                  )}
                </div>

                <div className="min-w-0 pb-1">
                  <DialogPrimitive.Title className="line-clamp-2 text-2xl leading-tight font-bold tracking-tight text-balance text-overlay-foreground sm:text-4xl">
                    {title}
                  </DialogPrimitive.Title>
                  <DialogPrimitive.Description className="sr-only">
                    {content}
                  </DialogPrimitive.Description>
                </div>
              </div>
            </div>
          }
          open={open}
          onOpenChange={setOpen}
        >
          <ScrollArea className="h-full min-h-0">
            <article className="px-5 py-6 sm:p-8">
              <p className="text-[15px] leading-7 whitespace-pre-wrap text-content sm:text-base sm:leading-8">
                {content}
              </p>
            </article>
          </ScrollArea>
        </MediaDescriptionDialog>
      )}
    </>
  );
}
