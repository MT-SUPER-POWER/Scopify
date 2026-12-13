import { createFileRoute } from "@tanstack/react-router";
import { CacheCleanupPage } from "./-components/CacheCleanupPage";

function CachePage() {
  return <CacheCleanupPage />;
}

export const Route = createFileRoute("/_dashboard/setting/_panel/cache/")({
  component: CachePage,
});
