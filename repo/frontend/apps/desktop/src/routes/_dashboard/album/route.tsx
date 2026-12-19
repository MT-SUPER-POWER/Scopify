import { createFileRoute, Outlet } from "@tanstack/react-router";

function AlbumLayout() {
  return (
    <div className="relative min-h-screen w-full bg-surface-raised font-sans [[data-acrylic-shell=true]_&]:bg-transparent">
      <Outlet />
    </div>
  );
}

export const Route = createFileRoute("/_dashboard/album")({
  component: AlbumLayout,
});
