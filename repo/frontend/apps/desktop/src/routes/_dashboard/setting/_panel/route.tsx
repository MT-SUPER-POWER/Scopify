import { createFileRoute, Outlet } from "@tanstack/react-router";
import { Suspense } from "react";

function SettingPanelLayout() {
  return (
    <div className="relative w-full px-6 pt-8 text-muted-foreground md:px-10">
      <Suspense fallback={null}>
        <Outlet />
      </Suspense>
    </div>
  );
}

export const Route = createFileRoute("/_dashboard/setting/_panel")({
  component: SettingPanelLayout,
});
