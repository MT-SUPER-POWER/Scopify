import { createFileRoute } from "@tanstack/react-router";
import { AiModelsPage } from "./-components/AiModelsPage";

function AiModelsRoutePage() {
  return <AiModelsPage />;
}

export const Route = createFileRoute("/_dashboard/setting/_panel/ai-models/")({
  component: AiModelsRoutePage,
});
