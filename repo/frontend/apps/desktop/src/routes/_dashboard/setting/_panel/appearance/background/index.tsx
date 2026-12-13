import { createFileRoute } from "@tanstack/react-router";
import { BackgroundThemeEditorPage } from "./-components/BackgroundThemeEditorPage";

function Page() {
  return <BackgroundThemeEditorPage />;
}

export const Route = createFileRoute("/_dashboard/setting/_panel/appearance/background/")({
  component: Page,
});
