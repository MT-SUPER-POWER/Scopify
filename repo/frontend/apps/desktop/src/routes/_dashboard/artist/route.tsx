import { createFileRoute, Outlet } from "@tanstack/react-router";
function ArtistLayout() {
  return (
    <div className="min-h-screen bg-surface-raised font-sans text-content">
      <Outlet />
    </div>
  );
}

export const Route = createFileRoute("/_dashboard/artist")({
  component: ArtistLayout,
});
