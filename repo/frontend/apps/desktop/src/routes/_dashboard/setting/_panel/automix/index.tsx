import { createFileRoute } from "@tanstack/react-router";
import { AutomixSettingsPage } from "./-components/AutomixSettingsPage";

function AutomixPage() {
  return <AutomixSettingsPage />;
}

export const Route = createFileRoute("/_dashboard/setting/_panel/automix/")({
  component: AutomixPage,
});
