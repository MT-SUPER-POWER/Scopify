import { createFileRoute } from "@tanstack/react-router";

import { useSocialAccount } from "@/hooks/social/useSocialQueries";
import { SocialStream } from "./-components/SocialStream";

function Page() {
  const { account } = useSocialAccount();
  return <SocialStream key={account} />;
}

export const Route = createFileRoute("/_dashboard/social/")({
  component: Page,
});
