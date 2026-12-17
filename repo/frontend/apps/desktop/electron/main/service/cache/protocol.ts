import { lstat } from "node:fs/promises";
import { dirname } from "node:path";
import { pathToFileURL } from "node:url";
import { net, protocol } from "electron";
import type { CacheFileBucket } from "@shared/contract";
import { isCacheFileBucket, resolveCacheFile } from "./blobStore";

export const CACHE_SCHEME = "scopify-cache";

export function registerCacheProtocolScheme(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: CACHE_SCHEME,
      privileges: {
        standard: true,
        secure: true,
        corsEnabled: true,
        supportFetchAPI: true,
        bypassCSP: true,
        stream: true,
      },
    },
  ]);
}

export function createCacheProtocolHandler(getRootDir: () => string) {
  return async (request: Request): Promise<Response> => {
    let filePath: string;
    try {
      const url = new URL(request.url);
      const bucket = url.hostname;
      if (
        url.protocol !== `${CACHE_SCHEME}:` ||
        url.username ||
        url.password ||
        url.port ||
        !isCacheFileBucket(bucket) ||
        !url.pathname.startsWith("/") ||
        request.url
          .split(/[?#]/, 1)[0]
          .split("/")
          .some((part) => /^(?:\.|%2e){1,2}$/i.test(part))
      ) {
        return new Response(null, { status: 403 });
      }
      const filename = decodeURIComponent(url.pathname.slice(1));
      filePath = resolveCacheFile(getRootDir(), bucket, filename);
    } catch {
      return new Response(null, { status: 403 });
    }

    try {
      // 不跟随桶目录或文件上的符号链接，避免把桶外内容暴露给渲染层。
      if (!(await lstat(dirname(filePath))).isDirectory() || !(await lstat(filePath)).isFile()) {
        return new Response(null, { status: 403 });
      }
    } catch (error) {
      const missing = (error as NodeJS.ErrnoException).code === "ENOENT";
      return new Response(null, { status: missing ? 404 : 403 });
    }
    return net.fetch(pathToFileURL(filePath).href, { headers: request.headers });
  };
}

export function toCacheUrl(
  bucket: CacheFileBucket,
  filename: string,
  rev?: string | number,
): string {
  const url = `${CACHE_SCHEME}://${bucket}/${encodeURIComponent(filename)}`;
  return rev === undefined ? url : `${url}?v=${encodeURIComponent(rev)}`;
}
