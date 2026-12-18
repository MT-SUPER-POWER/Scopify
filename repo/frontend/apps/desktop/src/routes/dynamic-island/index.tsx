import { createFileRoute } from "@tanstack/react-router";

import { runtime } from "@/lib/runtime";
import { DynamicIslandView } from "@/components/lyrics/surfaces/island/DynamicIslandView";

function DynamicIslandPage() {
  if (!runtime.capabilities.has("dynamic-island")) return null;
  return (
    <main className="size-full bg-transparent">
      <DynamicIslandView />
    </main>
  );
}

export const Route = createFileRoute("/dynamic-island/")({
  component: DynamicIslandPage,
});
