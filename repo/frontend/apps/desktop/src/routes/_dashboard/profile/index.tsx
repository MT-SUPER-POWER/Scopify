import { createFileRoute } from "@tanstack/react-router";

import { useSearchParams } from "@/lib/router/navigation";
import { useSocialAccount } from "@/hooks/social/useSocialQueries";
import { ProfileContent } from "./-components/ProfileContent";

function ProfilePage() {
  const { uid: self, account } = useSocialAccount();
  const params = useSearchParams();
  const uid = params.get("userId") || self;
  return <ProfileContent key={account + ":" + uid} uid={/^\d+$/.test(uid) ? uid : ""} />;
}

export const Route = createFileRoute("/_dashboard/profile/")({
  component: ProfilePage,
});
