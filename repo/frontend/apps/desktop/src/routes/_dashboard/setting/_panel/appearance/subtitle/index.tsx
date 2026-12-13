import { createFileRoute } from "@tanstack/react-router";
import { SubtitleThemeEditorPage } from "./-components/SubtitleThemeEditorPage";

function Page() {
  return <SubtitleThemeEditorPage />;
}

export const Route = createFileRoute("/_dashboard/setting/_panel/appearance/subtitle/")({
  component: Page,
});
