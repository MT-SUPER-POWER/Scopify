import React from "react";
import { Acrylic } from "@scopify/ui/scopify/components/acrylic";
import { CapabilityGate } from "@/components/provider/CapabilityGate";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useSidebarNarrow } from "@/hooks/sidebar/useSidebarNarrow";
import { selectIsAcrylicActive, useAcrylicUiStore } from "@/store/module/acrylicUi";
import { LibraryNavigation } from "./LibraryNavigation";
import { SidebarMenuMemo } from "./SidebarMenu";
import { SidebarPlaylistLibrary } from "./SidebarPlaylistLibrary";

function SidebarImpl() {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const isCollapsed = useSidebarNarrow(containerRef);
  const acrylicEnabled = useAcrylicUiStore(selectIsAcrylicActive);

  const inner = (
    <>
      <ScrollArea
        className="min-h-0 flex-1"
        viewportClassName="[&>div]:!block [&>div]:!min-w-0 [&>div]:!w-full"
      >
        <LibraryNavigation
          isCollapsed={isCollapsed}
          headerAction={!isCollapsed && <SidebarMenuMemo />}
        />
        <CapabilityGate requires="library.playlists">
          <SidebarPlaylistLibrary isCollapsed={isCollapsed} />
        </CapabilityGate>
      </ScrollArea>
      {isCollapsed && (
        <footer className="flex h-14 shrink-0 items-center justify-center border-t border-content/5 px-2">
          <SidebarMenuMemo isCollapsed />
        </footer>
      )}
    </>
  );

  return (
    <aside
      ref={containerRef}
      className={
        acrylicEnabled
          ? "@container/sidebar flex size-full min-h-0 flex-col bg-transparent"
          : "@container/sidebar flex size-full min-h-0 flex-col bg-transparent"
      }
    >
      {acrylicEnabled ? (
        <Acrylic
          elevation="none"
          radius="lg"
          className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[color-mix(in_srgb,var(--sidebar)_calc(var(--scopify-shell-panel-alpha,0.25)*72%),transparent)] backdrop-blur-[var(--scopify-shell-panel-blur,22px)] backdrop-saturate-[1.2] dark:bg-[color-mix(in_srgb,var(--sidebar)_calc(var(--scopify-shell-panel-alpha,0.25)*100%),transparent)]"
        >
          {inner}
        </Acrylic>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-border bg-sidebar shadow-[0_1px_2px_rgb(0_0_0/0.04)] dark:border-transparent dark:shadow-none">
          {inner}
        </div>
      )}
    </aside>
  );
}

export const Sidebar = React.memo(SidebarImpl);
export default Sidebar;
