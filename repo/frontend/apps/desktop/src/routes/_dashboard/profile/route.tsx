import { createFileRoute, Outlet } from "@tanstack/react-router";
import { Suspense } from "react";
import { ProfilePageSkeleton } from "@/components/profile/ProfilePageSkeleton";
import { cn } from "@/lib/utils";
import { socialPageClass, socialProfilePageClass } from "@/components/social/socialClasses";

function ProfileLayout() {
  return (
    <Suspense fallback={<ProfilePageSkeleton />}>
      <div className={cn(socialPageClass, socialProfilePageClass)}>
        <Outlet />
      </div>
    </Suspense>
  );
}

export const Route = createFileRoute("/_dashboard/profile")({
  component: ProfileLayout,
});
