# Native Audio Engine Source Attribution

This module (`repo/frontend/apps/desktop/native/audio-engine`) is derived from [SPlayer-Next](https://github.com/SPlayer-Dev/SPlayer-Next)'s `native/audio-engine` (licensed under **GNU Affero General Public License v3.0 / AGPL-3.0**).

- Original project: `https://github.com/SPlayer-Dev/SPlayer-Next`
- License: `AGPL-3.0` (compatible with Scopify's `AGPL-3.0` license)
- Modifications in Scopify:
  - Renamed crate to `scopify-audio-engine` and flattened Cargo workspace dependencies so it builds standalone inside Scopify.
  - Updated Scopify build, packaging, and loader scripts to support Windows and macOS targets.
  - Wired into Scopify's Electron Main `createNativeAudioHost`, IPC contract, Preload bridge, and renderer `nativeAudioEngineAdapter`.

All original copyright notices and license terms from SPlayer-Next and its upstream crates (`ffmpeg_audio`, `cpal`, `signalsmith-stretch`, etc.) are retained.
