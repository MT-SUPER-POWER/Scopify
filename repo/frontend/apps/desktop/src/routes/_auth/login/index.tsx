import { createFileRoute } from "@tanstack/react-router";
import { Suspense as RouteSuspense } from "react";
import RouteLoading from "./-loading";

import { Suspense } from "react";
import type { LoginHydrationGateProps } from "@/types/auth/login";
import { LoginForm } from "./-components/LoginForm";
import LoginSkeletonLoading from "./-components/LoginSkeletonLoading";

let hydrationReady = false;
let hydrationPromise: Promise<void> | null = null;

function HydrationGate({ children }: LoginHydrationGateProps) {
  if (!hydrationReady && typeof window !== "undefined") {
    if (!hydrationPromise) {
      hydrationPromise = new Promise((resolve) => {
        requestAnimationFrame(() => {
          hydrationReady = true;
          resolve();
        });
      });
    }
    throw hydrationPromise;
  }

  return <>{children}</>;
}

function Page() {
  return (
    <Suspense fallback={<LoginSkeletonLoading />}>
      <HydrationGate>
        <LoginForm />
      </HydrationGate>
    </Suspense>
  );
}

function PageRoute() {
  return (
    <RouteSuspense fallback={<RouteLoading />}>
      <Page />
    </RouteSuspense>
  );
}

export const Route = createFileRoute("/_auth/login/")({
  component: PageRoute,
});
