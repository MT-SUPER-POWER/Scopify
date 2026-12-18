import { copyFile, mkdir, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { STEM_MIXER_ASSET_PATH } from "../../src/constants/stemMixer";
import { AUTOMIX_WORKER_ENTRY } from "../../src/constants/automix";

const root = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
const output = join(root, "src", "public", STEM_MIXER_ASSET_PATH);
await mkdir(output, { recursive: true });

const mixerRoot = join(root, "src/lib/player/stemMixer");
const artifacts = await Bun.build({
  entrypoints: [
    join(mixerRoot, "folia/stemMixer.worklet.ts"),
    join(mixerRoot, "stemMixerGpu.worker.ts"),
    join(root, AUTOMIX_WORKER_ENTRY),
  ],
  outdir: output,
  naming: "[name].js",
  target: "browser",
});
if (!artifacts.success) throw new AggregateError(artifacts.logs, "Stem mixer asset build failed");
await copyFile(join(mixerRoot, "folia/LICENSE.demucs"), join(output, "LICENSE.demucs.txt"));

// Models are not bundled: Electron main downloads them on demand into userData/models.
// Drop the copy an older build left behind.
await rm(join(output, "htdemucs-wgsl.bin"), { force: true });
