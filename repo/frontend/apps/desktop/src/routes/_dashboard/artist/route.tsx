import { createFileRoute, Outlet } from "@tanstack/react-router";
function ArtistLayout() {
  return (
    <div className="min-h-screen bg-surface-raised font-sans text-content [[data-acrylic-shell=true]_&]:bg-transparent">
      <Outlet />
    </div>
  );
}

export const Route = createFileRoute("/_dashboard/artist")({
  component: ArtistLayout,
});
