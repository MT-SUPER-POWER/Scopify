import { createFileRoute } from "@tanstack/react-router";
import { BackendSettingsPage } from "./-components/BackendSettingsPage";

function BackendPage() {
  return <BackendSettingsPage />;
}

export const Route = createFileRoute("/_dashboard/setting/_panel/backend/")({
  component: BackendPage,
});
