import { realpathSync } from "node:fs";
import { createRequire, registerHooks } from "node:module";
import { resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

// Load each packaged backend without starting a server or using workspace
// dependencies that would be unavailable after installation.
process.env.NODE_ENV = "test";
const backend = realpathSync(resolve(process.argv[2], "backend"));
for (const [name, entry, method] of [
  ["ncm-api", "server.js", "serveNcmApi"],
  ["qq-music-api", "dist/src/app.js", "default"],
]) {
  const root = resolve(backend, name);
  const require = createRequire(resolve(root, "package.json"));
  const hooks = registerHooks({
    resolve(specifier, context, nextResolve) {
      const result = nextResolve(specifier, context);
      if (result.url.startsWith("file:") && !fileURLToPath(result.url).startsWith(root + sep)) {
        throw new Error(`${name} resolved ${specifier} outside its package: ${result.url}`);
      }
      return result;
    },
  });
  try {
    const api = require(resolve(root, entry));
    if (!api[method]) throw new Error(`Missing ${method} in ${entry}`);
    console.log(`[backend] Verified ${root}`);
  } finally {
    hooks.deregister();
  }
}
