import { createFileRoute, Outlet } from "@tanstack/react-router";
function LibraryLayout() {
  return (
    <main className="relative min-h-screen bg-surface-raised px-6 pt-8 pb-28 md:px-10 [[data-acrylic-shell=true]_&]:bg-transparent">
      <div className="relative z-10 mx-auto w-full max-w-7xl">
        <Outlet />
      </div>
    </main>
  );
}

export const Route = createFileRoute("/_dashboard/_library")({
  component: LibraryLayout,
});
