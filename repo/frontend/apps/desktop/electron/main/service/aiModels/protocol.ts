import { lstat } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { net, protocol } from "electron";
import { AI_MODELS_SCHEME, findAiModelByFile } from "./manifest";

export function registerAiModelsProtocolScheme(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: AI_MODELS_SCHEME,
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

/** Serves only manifest filenames from the models directory; never follows symlinks. */
export function createAiModelsProtocolHandler(getDirectory: () => string) {
  return async (request: Request): Promise<Response> => {
    let filePath: string;
    try {
      const url = new URL(request.url);
      if (
        url.protocol !== `${AI_MODELS_SCHEME}:` ||
        url.hostname !== "models" ||
        url.username ||
        url.password ||
        url.port ||
        !url.pathname.startsWith("/") ||
        request.url
          .split(/[?#]/, 1)[0]
          .split("/")
          .some((part) => /^(?:\.|%2e){1,2}$/i.test(part))
      ) {
        return new Response(null, { status: 403 });
      }
      const filename = decodeURIComponent(url.pathname.slice(1));
      if (!findAiModelByFile(filename)) return new Response(null, { status: 403 });
      filePath = join(getDirectory(), filename);
    } catch {
      return new Response(null, { status: 403 });
    }

    try {
      if (!(await lstat(filePath)).isFile()) return new Response(null, { status: 403 });
    } catch (error) {
      const missing = (error as NodeJS.ErrnoException).code === "ENOENT";
      return new Response(null, { status: missing ? 404 : 403 });
    }
    return net.fetch(pathToFileURL(filePath).href, { headers: request.headers });
  };
}
