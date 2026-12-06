const quote = (files) => files.map((file) => `"${file.replaceAll("\\", "/")}"`).join(" ");

export default {
  "**/*.{js,ts,cjs,mjs,jsx,tsx,mts,cts,json,jsonc,css,html,yml,yaml}": (files) => [
    `biome check --write --error-on-warnings --no-errors-on-unmatched ${quote(files)}`,
  ],
  "**/*.md": (files) => [`biome format --write --no-errors-on-unmatched ${quote(files)}`],
  // i18n: run x18n check when translation files, config, or scanned TS/TSX sources change.
  "{repo/frontend/apps/web/**/*.{ts,tsx},repo/frontend/packages/ui/folia/**/*.{ts,tsx},repo/frontend/apps/web/locales/*/*.json,x18n.config.ts}":
    () => ["pnpm run check:i18n"],
};
