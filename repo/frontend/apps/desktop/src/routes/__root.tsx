import { createRootRoute, Outlet } from "@tanstack/react-router";
import { BackendStatusNotifier } from "@/components/backend/BackendStatusNotifier";
import { DesktopPlaybackControllerCommandHandler } from "@/components/desktopWallpaper/DesktopPlaybackControllerCommandHandler";
import { FoliaStageStoreSync } from "@/components/lyrics/stage/FoliaStageStoreSync";
import { CompanionPlaybackProjectionProvider } from "@/components/player/CompanionPlaybackProjectionProvider";
import { I18nProvider } from "@/components/providers/i18n-provider";
import { COLOR_MODE_STORAGE_KEY, ThemeProvider } from "@/components/providers/theme-provider";
import { QueryProvider } from "@/components/shared/QueryProvider";
import { Toaster } from "@/components/ui/sonner";
import GlobalError from "./-root/GlobalError";

function RootLayout() {
  return (
    <ThemeProvider
      defaultTheme="dark"
      disableTransitionOnChange
      storageKey={COLOR_MODE_STORAGE_KEY}
    >
      <I18nProvider>
        <CompanionPlaybackProjectionProvider>
          <DesktopPlaybackControllerCommandHandler />
          <FoliaStageStoreSync />
          <QueryProvider>
            <BackendStatusNotifier />
            <Outlet />
          </QueryProvider>
          <Toaster position="top-center" duration={3000} />
        </CompanionPlaybackProjectionProvider>
      </I18nProvider>
    </ThemeProvider>
  );
}

export const Route = createRootRoute({
  component: RootLayout,
  errorComponent: GlobalError,
});
