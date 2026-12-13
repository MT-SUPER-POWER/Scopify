import { createFileRoute } from "@tanstack/react-router";
import MePage from "./-components/MePage";

function Page() {
  return <MePage />;
}

export const Route = createFileRoute("/_dashboard/me/")({
  component: Page,
});
