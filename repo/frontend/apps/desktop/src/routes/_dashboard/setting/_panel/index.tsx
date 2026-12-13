import { createFileRoute } from "@tanstack/react-router";
import SettingsPage from "./-components/SettingsPage";

function Page() {
  return <SettingsPage />;
}

export const Route = createFileRoute("/_dashboard/setting/_panel/")({
  component: Page,
});
