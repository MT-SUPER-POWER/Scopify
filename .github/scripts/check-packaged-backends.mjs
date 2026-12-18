import { mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createRequire, registerHooks } from "node:module";
import { tmpdir } from "node:os";
import { resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

// Load each packaged backend without starting a server or using workspace
// dependencies that would be unavailable after installation.
const backend = realpathSync(resolve(process.argv[2], "backend"));
// Match startEmbeddedBackend's first-run setup without touching a user's token.
const temp = mkdtempSync(resolve(tmpdir(), "scopify-backends-"));
process.on("exit", () => rmSync(temp, { recursive: true, force: true }));
Object.assign(process.env, { NODE_ENV: "test", TMPDIR: temp, TEMP: temp, TMP: temp });
writeFileSync(resolve(temp, "anonymous_token"), "");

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
