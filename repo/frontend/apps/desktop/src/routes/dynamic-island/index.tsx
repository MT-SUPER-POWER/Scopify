import { createFileRoute } from "@tanstack/react-router";

import { DynamicIslandView } from "@/components/lyrics/surfaces/island/DynamicIslandView";

function DynamicIslandPage() {
  return (
    <main className="size-full bg-transparent">
      <DynamicIslandView />
    </main>
  );
}

export const Route = createFileRoute("/dynamic-island/")({
  component: DynamicIslandPage,
});
