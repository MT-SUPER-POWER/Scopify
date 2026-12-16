import { defineConfig } from "vitest/config";
import tsconfigPaths from "vite-tsconfig-paths";

export default defineConfig({
  plugins: [tsconfigPaths({ projects: ["./tsconfig.json"] })],
  test: {
    include: ["tests/**/*.test.{ts,tsx}"],
    // The main and renderer suites mock some of the same modules with different exports.
    isolate: true,
  },
});
