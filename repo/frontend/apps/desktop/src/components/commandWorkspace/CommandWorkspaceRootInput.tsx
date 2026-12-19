import { Command } from "lucide-react";
import { useFoliaPlaybackControlsStore } from "@/store/module/foliaPlaybackControls";
import type { CommandWorkspaceRootInputProps } from "@/types/commandWorkspace/model";

export function CommandWorkspaceRootInput({
  inputRef,
  onChange,
  onKeyDown,
  query,
}: CommandWorkspaceRootInputProps) {
  const capsuleLaunch = useFoliaPlaybackControlsStore((state) => state.commandWorkspaceLaunch);
  const shouldFocusInput =
    !capsuleLaunch ||
    typeof window === "undefined" ||
    !window.matchMedia("(pointer: coarse)").matches;
  return (
    <div className="flex items-center gap-3 px-5 py-4">
      <Command className="size-5 shrink-0 text-content-muted" />
      <span className="text-base font-medium text-content-muted">&gt;</span>
      <input
        ref={inputRef}
        autoFocus={shouldFocusInput}
        value={query}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={onKeyDown}
        placeholder="搜索命令"
        className="min-w-0 flex-1 border-none bg-transparent text-base font-medium text-content outline-none placeholder:text-acrylic-muted-foreground"
      />
    </div>
  );
}
