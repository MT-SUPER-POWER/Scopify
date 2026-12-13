import { createFileRoute, Outlet } from "@tanstack/react-router";
import { Suspense } from "react";
import { CategoryTabs } from "./-components/CategoryTabs";

function SearchLayout() {
  return (
    <div className="mx-auto min-h-full w-full max-w-400 p-6 pt-6 text-content">
      <Suspense fallback={null}>
        <CategoryTabs />
      </Suspense>
      <Outlet />
    </div>
  );
}

export const Route = createFileRoute("/_dashboard/search")({
  component: SearchLayout,
});
