import { isApiError } from "@/lib/web/apiError";
import type { QueryErrorPolicyState, QueryFailureKind } from "@/types/query/boundary";

export function throwQueryErrorWithoutData(_error: unknown, query: QueryErrorPolicyState): boolean;
export function throwQueryErrorWithoutData(_error: Error, query: QueryErrorPolicyState): boolean;
export function throwQueryErrorWithoutData(_error: unknown, query: QueryErrorPolicyState) {
  return query.state.data === undefined;
}

export function getQueryFailureKind(error: unknown): QueryFailureKind {
  if (!isApiError(error)) return "unexpected";
  if (error.kind === "business" || error.kind === "unauthenticated") return error.kind;
  return "network";
}

/** 连不上服务（断网、超时）是全局问题；5xx 等仍按区域各自处理。 */
export function isConnectivityFailure(error: unknown) {
  return isApiError(error) && (error.kind === "network" || error.kind === "timeout");
}
