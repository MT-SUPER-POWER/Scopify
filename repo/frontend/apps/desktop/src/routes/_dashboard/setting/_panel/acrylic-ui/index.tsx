import { createFileRoute } from "@tanstack/react-router";
import { AcrylicUiSettingsPage } from "./-components/AcrylicUiSettingsPage";

function AcrylicUiPage() {
  return <AcrylicUiSettingsPage />;
}

export const Route = createFileRoute("/_dashboard/setting/_panel/acrylic-ui/")({
  component: AcrylicUiPage,
});
