import { createRouter } from "@tanstack/react-router";
import { ErrorFallback } from "@/components/shared/ErrorFallback";
import { routeTree } from "./routeTree.gen";
import NotFound from "./routes/-root/NotFound";

/** 查询参数保持原始字符串：歌曲、歌单 ID 可能超过 JS 安全整数，不能经过 JSON 解析。 */
function parseSearch(search: string): Record<string, string> {
  return Object.fromEntries(new URLSearchParams(search));
}

function stringifySearch(search: Record<string, unknown>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(search)) {
    if (value !== undefined && value !== null) params.append(key, String(value));
  }
  const query = params.toString();
  return query ? `?${query}` : "";
}

export const router = createRouter({
  routeTree,
  defaultPreload: false,
  // 滚动位置由 NavigationScrollCoordinator 管理。
  scrollRestoration: false,
  parseSearch,
  stringifySearch,
  defaultErrorComponent: ({ error, reset }) => <ErrorFallback error={error} reset={reset} />,
  defaultNotFoundComponent: NotFound,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
