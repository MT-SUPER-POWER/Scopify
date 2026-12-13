import type { QueryClient } from "@tanstack/react-query";
import { useRouter } from "@/lib/router/navigation";
import { useCallback, useRef } from "react";

import {
  createProviderSwitchSteps,
  switchProvider,
  takePendingProviderSwitch,
} from "@/lib/providers/switchProvider";

/**
 * Runs the platform switch a finished login asked for. It returns the handler for the query
 * cache's restore, because the request must wait until the persisted cache is back, or the
 * restore would refill what the switch cleared.
 */
export function useProviderSwitchRequests(queryClient: QueryClient) {
  const router = useRouter();
  const routerRef = useRef(router);
  routerRef.current = router;

  return useCallback(() => {
    const target = takePendingProviderSwitch();
    if (!target) return;
    void switchProvider(
      target,
      createProviderSwitchSteps(queryClient, () => routerRef.current.replace("/")),
    );
  }, [queryClient]);
}
