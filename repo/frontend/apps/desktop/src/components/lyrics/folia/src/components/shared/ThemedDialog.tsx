import { Acrylic } from "@scopify/ui/scopify/components/acrylic";
import { useKitReducedMotion } from "@scopify/ui/scopify/components/folia-panel/motion";
import { panelTokens } from "@scopify/ui/scopify/components/folia-panel/tokens";
import { useFoliaModalFocus } from "@/hooks/lyrics/useFoliaModalFocus";
import type { FoliaThemedDialogProps } from "@/types/lyrics/components";
import React, { useRef, type CSSProperties } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";

const ThemedDialog: React.FC<FoliaThemedDialogProps> = ({
  isOpen,
  onClose,
  isDaylight = false,
  title,
  description,
  headerActions,
  children,
  footer,
  maxWidthClass = "max-w-md",
  closeDisabled = false,
  closeDisabledTitle,
}) => {
  const dialogRef = useFoliaModalFocus<HTMLDivElement>(isOpen, onClose);
  const reduced = useKitReducedMotion();
  const isMouseDownOnOverlayRef = useRef(false);
  const palette = {
    primaryColor: isDaylight ? "#171b27" : "#f0f0f3",
    accentColor: isDaylight ? "#2454e8" : "#90adff",
  };
  const surfaceStyle = {
    ...panelTokens(isDaylight, palette, reduced),
    "--scopify-acrylic-surface": "var(--pn-glass)",
    "--scopify-acrylic-shadow": "var(--pn-shadow)",
    "--scopify-acrylic-foreground": "var(--st-t1)",
    "--scopify-acrylic-muted-foreground": "var(--st-t2)",
    "--text-primary": "var(--st-t1)",
    "--text-secondary": "var(--st-t2)",
    "--text-accent": "var(--st-accent)",
    "--st-card": isDaylight ? "rgba(255, 255, 255, 0.62)" : "rgba(255, 255, 255, 0.06)",
    "--st-pv": isDaylight ? "rgba(236, 236, 239, 0.72)" : "rgba(0, 0, 0, 0.26)",
    colorScheme: isDaylight ? "light" : "dark",
  } as CSSProperties;

  const handleOverlayMouseDown = (event: React.MouseEvent<HTMLDivElement>) => {
    isMouseDownOnOverlayRef.current = event.target === event.currentTarget;
  };

  const handleBackdropClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (closeDisabled) return;
    if (event.target === event.currentTarget && isMouseDownOnOverlayRef.current) {
      onClose();
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          data-folia-keyboard-window="true"
          className="fixed inset-0 z-[200] flex items-center justify-center p-4"
          style={{
            backgroundColor: isDaylight ? "rgba(24, 18, 12, 0.24)" : "rgba(0, 0, 0, 0.36)",
          }}
          onMouseDown={handleOverlayMouseDown}
          onClick={handleBackdropClick}
        >
          <Acrylic asChild elevation="modal" radius="panel">
            <motion.div
              ref={dialogRef}
              data-folia-modal-layer="200"
              tabIndex={-1}
              role="dialog"
              aria-modal="true"
              aria-label={title}
              initial={{ scale: 0.96, opacity: 0, y: 10 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.98, opacity: 0, y: 6 }}
              transition={{ type: "spring", stiffness: 280, damping: 24 }}
              onClick={(event) => event.stopPropagation()}
              style={surfaceStyle}
              className={`st-window relative w-full ${maxWidthClass} p-6 text-[color:var(--st-t1)] outline-none`}
            >
              <button
                type="button"
                onClick={onClose}
                disabled={closeDisabled}
                title={closeDisabled ? closeDisabledTitle : undefined}
                className={`absolute top-4 right-4 rounded-full p-2 text-[color:var(--st-t2)] transition-colors ${
                  closeDisabled
                    ? "opacity-25"
                    : "hover:bg-[var(--st-fill)] hover:text-[color:var(--st-t1)]"
                }`}
              >
                <X size={18} />
              </button>

              <div className="mb-5 pr-10">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="min-w-0 text-xl font-bold text-[color:var(--st-t1)]">{title}</h2>
                  {headerActions && <div className="shrink-0">{headerActions}</div>}
                </div>
                {description && (
                  // pre-line so a description can break where its meaning does rather
                  // than wherever the width happens to run out.
                  <p className="mt-2 text-sm whitespace-pre-line text-[color:var(--st-t2)]">
                    {description}
                  </p>
                )}
              </div>

              <div>{children}</div>

              {footer && <div className="mt-5 flex items-center justify-end gap-3">{footer}</div>}
            </motion.div>
          </Acrylic>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default ThemedDialog;
