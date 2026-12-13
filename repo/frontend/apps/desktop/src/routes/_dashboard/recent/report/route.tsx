import { createFileRoute, Outlet } from "@tanstack/react-router";
function ListeningReportLayout() {
  return (
    <main className="relative min-h-screen overflow-x-hidden bg-surface pb-32">
      <Outlet />
    </main>
  );
}

export const Route = createFileRoute("/_dashboard/recent/report")({
  component: ListeningReportLayout,
});
