import { createFileRoute } from "@tanstack/react-router";
import { Suspense } from "react";
import { ListeningReportView } from "./-components/ListeningReportView";

function RecentListeningReportPage() {
  return (
    <Suspense>
      <ListeningReportView />
    </Suspense>
  );
}

export const Route = createFileRoute("/_dashboard/recent/report/")({
  component: RecentListeningReportPage,
});
