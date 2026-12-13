import { createFileRoute, Outlet } from "@tanstack/react-router";
import { Suspense } from "react";

function SocialLayout() {
  return (
    <Suspense>
      <Outlet />
    </Suspense>
  );
}

export const Route = createFileRoute("/_dashboard/social")({
  component: SocialLayout,
});
