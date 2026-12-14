import { createFileRoute } from "@tanstack/react-router";
import { Suspense as RouteSuspense } from "react";
import RouteLoading from "./-loading";

import { Suspense, useEffect, useState } from "react";
import type { LoginHydrationGateProps } from "@/types/auth/login";
import { LoginForm } from "./-components/LoginForm";
import LoginSkeletonLoading from "./-components/LoginSkeletonLoading";

let hydrationReady = false;

function HydrationGate({ children }: LoginHydrationGateProps) {
  const [ready, setReady] = useState(() => hydrationReady || typeof window === "undefined");

  useEffect(() => {
    if (ready) return;
    const frame = requestAnimationFrame(() => {
      hydrationReady = true;
      setReady(true);
    });
    return () => cancelAnimationFrame(frame);
  }, [ready]);

  if (!ready) return <LoginSkeletonLoading />;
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
