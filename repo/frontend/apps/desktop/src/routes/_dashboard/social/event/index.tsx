import { createFileRoute } from "@tanstack/react-router";

import { useSearchParams } from "@/lib/router/navigation";
import { useSocialAccount } from "@/hooks/social/useSocialQueries";
import { SocialEventDetail } from "./-components/SocialEventDetail";

function Page() {
  const params = useSearchParams(),
    { account } = useSocialAccount();
  const target = { id: params.get("id") ?? "", uid: params.get("uid") ?? "" };
  return <SocialEventDetail key={account + ":" + target.id} target={target} />;
}

export const Route = createFileRoute("/_dashboard/social/event/")({
  component: Page,
});
