import { createFileRoute } from "@tanstack/react-router";

import { TaskbarLyricView } from "@/components/lyrics/surfaces/taskbar/TaskbarLyricView";

function TaskbarLyricPage() {
  return (
    <main className="size-full bg-transparent">
      <TaskbarLyricView />
    </main>
  );
}

export const Route = createFileRoute("/taskbar-lyric/")({
  component: TaskbarLyricPage,
});
