import { useCallback } from "react";
import { useRouter } from "@/lib/router/navigation";
import type { QueryParams } from "@/types/core/router";

/**
 * 辅助函数：将对象转换为 URL 查询字符串并拼接到 URL 后
 */
const buildUrlWithQuery = (url: string, query?: QueryParams) => {
  if (!query || Object.keys(query).length === 0) return url;

  // 分离原有的 path 和可能已经存在的 query
  const [path, existingQuery] = url.split("?");
  const params = new URLSearchParams(existingQuery || "");

  Object.entries(query).forEach(([key, value]) => {
    if (value === undefined || value === null) return;

    // 如果是对象或数组，使用 JSON 序列化；其他类型直接转为字符串
    const strValue = typeof value === "object" ? JSON.stringify(value) : String(value);
    params.set(key, strValue);
  });

  return `${path}?${params.toString()}`;
};

/** 带查询参数对象的路由跳转：查询串在这里拼好，路由器只负责按地址导航。 */
export function useSmartRouter() {
  const router = useRouter();

  const push = useCallback(
    (url: string, query?: QueryParams) => {
      router.push(buildUrlWithQuery(url, query), { scroll: false });
    },
    [router],
  );

  const replace = useCallback(
    (url: string, query?: QueryParams) => {
      router.replace(buildUrlWithQuery(url, query), { scroll: false });
    },
    [router],
  );

  const back = useCallback(() => {
    router.back();
  }, [router]);

  const forward = useCallback(() => {
    router.forward();
  }, [router]);

  return { push, replace, back, forward };
}
