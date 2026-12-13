import { ReactQueryDevtools } from "@tanstack/react-query-devtools";

import { useQueryDevtoolsCornerSnap } from "@/hooks/useQueryDevtoolsCornerSnap";
import { cn } from "@/lib/utils";

/** Keep the native Devtools launcher and panel, but position the launcher ourselves. */
export function QueryDevtools() {
  const { corner, isDragging, ...dragHandlers } = useQueryDevtoolsCornerSnap();
  const atTop = corner.startsWith("top");

  return (
    <>
      {/* Electron hit-tests window drag regions independently of the launcher's z-index. */}
      {isDragging && (
        <div aria-hidden data-no-window-drag className="fixed inset-0 z-[99999] cursor-grabbing" />
      )}
      <div
        {...dragHandlers}
        data-no-window-drag
        className={cn(
          "fixed z-[100000] [&_.tsqd-main-panel]:[-webkit-app-region:no-drag]",
          "[&_.tsqd-open-btn-container]:touch-none [&_.tsqd-open-btn-container]:select-none",
          atTop ? "top-[calc(env(titlebar-area-height,0px)_+_12px)]" : "bottom-3",
          corner.endsWith("left") ? "left-3" : "right-3",
          isDragging && "[&_.tsqd-open-btn]:cursor-grabbing!",
        )}
      >
        <ReactQueryDevtools
          initialIsOpen={false}
          buttonPosition="relative"
          position={atTop ? "top" : "bottom"}
        />
      </div>
    </>
  );
}
