# Folia source snapshot

This directory vendors the playback-stage presentation runtime from [`chthollyphile/folia-major`](https://github.com/chthollyphile/folia-major) at commit `0a3d0980ae81002b291617c819b308a2e6207b14` (2026-07-22).

Selected upstream presentation updates are reviewed and recorded separately from the original full-copy baseline:

- `55e67e13e79a8b183de038557e002a1bf4ce228e` — correct Nomand image sampling direction for daylight generated-color themes.
- `a41e20e85b19f0c4438f0ce79e529952300229f8` — add Pendolo chorus emphasis and animation-intensity motion profiles.
- `c3d0f9a96999615499d326139601be7e39d6a483` — add the complete Sonnet / 商籁 Pixi lyric-PV visualizer, tuning panel, and performance guidance from Folia v0.6.10.
- `ed7b29732168a95e821cd6f149a3fefd8bb3e54e` — measure Cappella message height from the actual wrapped lyric bubble and reserve a safe lower viewport area.
- `bb70a1c` through `40f0d13` — update Sonnet to the reviewed v2 layout and camera pipeline, including ShotFlow, poster blocks, semi-hero typography and artifacts, measured frame decoration, deterministic camera tracking, expanded MG scenes, and fixed-geometry growth.
- `5d61d77` through `2a181f9` — add the opt-in Sonnet full-scene post-process pipeline from Folia v0.6.15, including film grain, contrast, corrected RGB shift, halftone, vignette, lens distortion and chromatic dispersion. The reviewed final defaults keep the pipeline disabled until the user enables it.
- `a0481ff`, `c939b1d`, `0b98951`, `581b7a0`, `3a36230`, and `d71d949` — add translation / romanization / hidden subtitle modes, independent subtitle scaling, the theme-aware fading subtitle backdrop, the iOS compositing fix, and complete Sonnet subtitle-settings wiring.
- `40d31e906af97e08cbeb113c80feb5c83b69fd05` — make Sonnet preserve its designed role hierarchy in automatic mode while honoring the Lyric Stage theme's manual global font-weight override from Folia v0.6.16.
- `47d5eaad` through `b68fa68e` — backport Monet's v0.7 correctness fixes for atomic token measurement, late web-font invalidation, container-aware sizing, active-line height, long-glyph sweep clipping, and Blob portrait replacement.
- `19e120e8` and `2cefc8fc` — preserve Sonnet transparency and release retained Pixi display resources when cached scenes leave the visible set.
- `35de348f` and `37cb1a4d` — adapt the v0.7 Electron export fixes to Scopify's Desktop Contract: current-display DPI sizing, Canvas crop output, capture cleanup, and exact restoration of window bounds and presentation state.
- `34e6d2258225610a178dde6ed1c406b699336c8a` — review Folia v0.7.0 and add the complete Tempera / 凝彩 Pixi visualizer, user image pool, Still mode, and the shared Pixi resource-lifecycle helper required by the new renderer set.

- `c3d689186682e91fba42167dd511518867c73981` — group Sonnet chromatic-aberration copies in one shared layer, synchronizing glyph transforms without alternating screen/normal blend modes for each glyph. Touched runtime/view types live in Scopify's `types/lyrics/folia`, with compatibility type exports at vendor paths.

- `8653101223a785cc05b90d772817615e5d51c323` — retain Monet's portrait frame and decode new covers before bounded layered crossfades. Host hook, helper and types live under Scopify's lyrics domain directories.

- `a36efc1d` and `57d3f806` — reserve Monet header width for portrait bleed and drag offset; clamp long titles without clipping accents or descenders.

- `8764ab2781ce50de24d8af608967fab2a82e1b4e` — bound Pendolo's clockwork canvas to its visible content rather than the whole viewport; keep canvas props in Scopify's lyrics-domain types.

- `1220c0eb` — snap Sonnet and Tempera renderer resolution to a smaller Pixi texture-pool bucket when the resolution reduction stays within 25%; align Tempera filter-pass resolutions and keep shared helpers/types in Scopify's lyrics-domain directories.

- `a69dd947b9e0679685f0a243434060ec15c96781` (measurement portion) — share bounded text-width caches across Sonnet and Tempera layout calls; preserve local typography and keep measurement types in the lyrics domain.

- `a69dd947b9e0679685f0a243434060ec15c96781` (Sonnet handover portion) — retain the Pixi application across songs, stage the next scene and pre-roll neighbours over separate frames. Shared host/song hooks live in Scopify's lyrics hooks; pure decisions and types live in their domain directories. Local adaptations isolate asynchronous drains by runtime lifetime, let paused dissolves settle, and compare complete lyric content rather than only the first line and line count.

- `a69dd947b9e0679685f0a243434060ec15c96781` and `b2fd832316783a7e58d07679c8fd31088f73a630` (Tempera handover portion) — retain the Pixi application and image textures across songs, stage the next scene before a direct cut, and release retired scenes over later frames. Local adaptations settle a pending cut when paused and continue retiring scenes when the new program has no paragraphs.

- `d9e3efaa` — Tempera whole-line lyrics: one shot per source line, decor drawn from the rest of the song instead of echoing the line on screen. The program options type lives in Scopify's `types/lyrics/folia/temperaProgram.ts`.

- `3e081df8`, `2bd16cbc` and `acf7ffc9` (as of v0.7.18) — Tempera canvas-image pool zip backup with append / replace import, all-or-nothing rollback, the 512 MB declared-size guard and the dialog close lock. The archive services keep Folia's `services/` paths over Scopify's asset store; the draft and file actions live in `hooks/lyrics/useTemperaImagePool.ts`, shared types in `types/lyrics/folia/temperaImagePool.ts`, and the download helpers in `lib/web/download.ts`. Local adaptations: results are reported through Scopify's toasts, replacing a non-empty pool is confirmed inside the import menu instead of `window.confirm`, and the dialog keeps Scopify's existing styling rather than Folia's daylight tokens.

- `90a30fba` — Monet audio-visualization toggle. A tuning without the field still shows the spectrum, so older themes and other hosts are unaffected.

- `f1e4f577` and `a2874584` — the stage pointer hides with the auto-hidden player chrome and every interaction (move, press, wheel) reveals both; a held pointer keeps the chrome up. The opt-out is the stage setting `autoHideCursorWithChrome`, and the cursor scope is the visual layer in `LyricStage`, so controls and dialogs keep their pointer.

- `2bd643a8` — raise Pixi's default fragment precision to highp before any program compiles. The loader is Scopify's shared `lib/lyrics/folia/loadPixi.ts`, used by Sonnet, Tempera and Lattice; Pixi 8.19 already supports the option, so no dependency bump was needed.

- `66119721` — destroy Pixi display trees node by node so each Graphics releases its own GraphicsContext and GPU buffers, and unload those contexts with the views. Sonnet and Tempera scenes, overlays and credits use it; Lattice's quad deletes its buffers on destroy.

- `2a7cd5e0` — Sonnet's arc gauge moves to each arc's start point before drawing, removing the stray extra ring and connector.

- `65f8a59f` and `161756cb` — Latent's paper shaders run without MSAA or a depth buffer and lose their WebGL context once the canvas leaves the document. The helper lives in Scopify's `lib/lyrics/folia/paperShaderContext.ts`.

- `62dceafd` — Sonnet applies settings through `setTuning` on the live runtime; only `textureResolution`, `showOnlyText` and `showBackgroundDecor` stay in the host's rebuild key.

- `75804bfa` — Sonnet skips redrawing AnimatedGraphics, the open frame and empty guide layers while their clamped progress is unchanged, caches each shot's tracking data in a WeakMap, and reads the fitted renderer size instead of the host's layout each frame.

- `68e3360c` and `21957740` — Sonnet's AnimatedGraphics skips commands still waiting for their stagger window unless an arc-led neighbour depends on the shared path; transition filters are pinned to the viewport so they no longer follow the drawn-in bounds.

- `cbc97c30` and `fcb95450` (uniform guard) — Latent writes audio-driven uniforms through the mount's `setUniformValues` while the shader animates instead of drawing on the spot, and writes layer styles only when they change. The helper is `lib/lyrics/folia/paperShaderUniforms.ts`; Scopify's stall watchdog still remounts a shader whose own loop stops.

- `656025bf` — Monet word sweeps read the live clock only on the active line (glow on active and passed lines) and a still clock elsewhere; the audio overlay rebuilds its gradients only when the canvas size changes. Scopify's rail is still the single `MonetLyricsRail.tsx`.

- `ef523089` — Tempera shares gradient fills per shot and tone and destroys them with scenes and credits posters; the wipe block keeps its geometry and slides by transform; block stagger is resolved once per pace; renderFrame reads the fitted size. Upstream's overlay and credits modules are still inside Scopify's runtime, so the changes land there.

- `d1d94640` and the helper part of `f9b331dc` — adds the shared `textMeasureCache.ts` (`rememberBounded`, `measurePrefixOffsets`) and bounds Fume's segment measurement cache at 2,048 entries. The rest of `f9b331dc` only swaps six existing hand-written caches for the helper without changing behaviour, so those call sites were left as they are.

- `5dfc0105` — `colorMix` caches each parsed colour string (512 entries) with unchanged outputs; Fume's background caches line-shape gradients per context.

- `d88b3834` — Claddagh writes each glyph span's transform, opacity, colour, text shadow and filter only when the string changes. Scopify has no glow quantization (that belongs to the Linux-only fix), so the filter is the blur alone.

- `04b16c6e` and `fcb95450` (Cadenza part) — Cadenza writes overlay word styles and glyph shadows only when they change, splits graphemes and measures ascent once per placement (re-measured after a web font loads), buckets placements by status instead of sorting, and tracks live overlay nodes by frame number. The loop body became a `drawPlacement` closure instead of upstream's re-indented nested loop; Scopify has no Linux `will-change` toggle.

- `f79a40ca` — Tempera's corner marks get their own `showCornerMarks` tuning (default on), decoupled from `showDecor`; toggling it redraws only the overlay.

- `871a7ba6` and `f68461ac` — `SubtitleContentMode` gains `both`; the shared bottom overlay stacks romanization above translation with the shared secondary-row style, and single-track consumers (Lattice, harmony, Scopify's Archive) fold `both` to translation. Track types live in `types/lyrics/folia/subtitleTrack.ts`; the command-palette cycle helper was not needed because Scopify lists each mode as its own command.

- `5809e8e8` and `5b2bbb6d` — Pendolo resolves its subtitle rows through `pendoloSubtitleTracks.ts` for both measuring and drawing, honouring the subtitle mode (it previously always showed translation). Local adaptations: rows keep Scopify's fixed weights and scale with `lyricsFontScale` as before rather than the separate subtitle scale.

- `43f27c36` — Monet measures and renders per-track subtitle rows under the active lyric from the subtitle mode (it previously only showed `line.translation`); the layout cache key carries the mode and row texts. Local adaptation: Scopify's Monet keeps its fixed 500 / 400 weights and fixed line-height ratios, as it has no theme font-weight inputs.

- `4eee4ba8` — video layer behind lyrics + Sora blank background:
  - Adds `<VideoLayer />` rendered between the visualizer background and lyric overlays, driven by audio playback time with drift correction and seek resync.
  - Adds Sora blank mode (`blank` in `SoraBackgroundTuning`) that bypasses WebGL canvas mounting and renders a flat solid background, with quick-control and settings toggle rows.
  - Local adaptations: Video file handles and fallback blobs are stored in Scopify's `scopify-folia-stage` IndexedDB (`foliaVideoStorage.ts` / `foliaAssetStorage.ts`). Video layer settings (`useVideoLayerSettingsStore`) are excluded from visualizer appearance payload import/export and OBS surfaces.

- `2b824ea5` — loosen pure music detection and handle empty lyrics handover:
  - Adds pure music notice recognition in `src/utils/lyrics/pureMusic.ts` and companion staff detection in `staffCredits.ts`: matches text patterns like 「纯音乐，请欣赏」, 「此歌曲为没有填词的纯音乐，请您欣赏」 with punctuation/whitespace/traditional variants and KRC/YRC timing tags stripped. Companion lines (staff credits, metadata, title headers, filler lines) are tolerated; any genuine lyric line invalidates pure music status.
  - Updates `decideSongCommit` in `songHandover.ts`: when a song's lyrics become empty (`lyricsSignature === ""` while `isCommittedInstrumental === false`), switches to `watch` rather than `idle`, settling into instrumental mode without leaving cleared lyric lines frozen on screen.
  - Local adaptations: Integrated into `neteaseLyricAdapter.ts` to zero out lines and mark `isPureMusic: true` for unflagged pure music tracks; guarded `adaptLyricDataToFolia` to return `lines: []` when pure music is detected.

- `e8817f8a` and `3ca71d57` — Pendolo clockwork gear decor drawn with WebGL2:
  - Caches gear geometry into a local-space mesh with per-vertex partId (`pendoloClockworkMeshes.ts`), passing part origins and rotation angles via uniform tables to draw in a single draw call.
  - Automatically falls back to Canvas2D (`pendoloClockworkDraw2d.ts`) when WebGL2 context or shaders fail, during context loss, or when a cover image lacks CORS headers; restores WebGL2 once supported.
  - Releases WebGL context upon unmount via `WEBGL_lose_context` (`pendoloClockworkWebGL.ts`).
  - Preserves Scopify's content-bounding box calculation (`pendoloClockworkScene.ts`) so canvases cover only the mechanical area.

- `adf86215` (Folia v0.7.24) — adds 町景 (Machi) and 雾笺 (Nebbia), both copied file for file under `components/visualizer/machi/` and `components/visualizer/nebbia/` together with the shared helpers they need (`lucidePath2d.ts`, `styleTransition/firstFrame.ts`, `utils/themeColorMath.ts`, and `utils/lyrics/interlude.ts` for the interlude test that upstream keeps in `parserCore.ts`). Machi is a three.js town-diorama renderer (convenience store, petrol station, Kowloon bar; time of day, weather, pinned camera views, depth of field, quality presets, and the viewfinder bar on the player page); Nebbia is a WebGL2 fogged bus-window renderer in which each character is written stroke by stroke. Local adaptations:
  - Tunings live in the renderers' own `types.ts` (no renderer imports) and are re-exported from `src/types.ts`; stored values go through `machiTuning.ts` / `nebbiaTuning.ts` from `lib/lyrics/foliaStageSettings.ts`. Props follow Scopify's named `machiTuning` / `nebbiaTuning` convention instead of upstream's tuning bundle, and `onClosePanel` is threaded through the stage panel for Machi's viewfinder button.
  - The settings window kit the two panels use upstream (`modal/settings/kit`) does not exist here: `visualizer/panelRows.tsx` keeps its names (`Group`, `Row`, `Segmented`, `PictureGrid`, `SliderRow`, `ToggleRow`) on Scopify's panel look, and the viewfinder bar draws its few controls itself on dark glass.
  - Smart-beat effects are left out because they need Folia's beat_this clock and htdemucs stem analysis, which Scopify does not have: Machi's neon / ripple / screen-flash resolvers (`engine/beatFx.ts` keeps the frame, constants and curves, and the scene always draws its normal values), Nebbia's 疏雨轻车 (`nebbiaDrizzleRide.ts` is the "effect off" case: rain follows the 1-3.5 kHz band, the bus jolts at random; `nebbiaDrumBumps.ts` is removed, `nebbiaVocalEnvelope.ts` keeps the envelope type).
  - Nebbia's stroke-order data (AnimCJK) is generated by a Vite plugin at upstream build time and is not shipped here, so `nebbia-strokes.json` is not found and every character falls back to skeleton tracing, which upstream does too when the file is missing.
  - The bottom subtitle keeps Scopify's `subtitleContentMode` props; upstream v0.7.24's row layout (`SubtitleOverlayLayout`) is a separate feature not ported here.

- `ba70dd18` (Folia mainline merge of #956, 2026-10-31) — Nebbia's load and steady-state performance work only, taken as a three-way merge of `nebbia/` (base `adf86215`, both sides formatted with Scopify's Prettier options) and none of the feature work that followed (aquarium, snow and dew glass, scenery toggles, render-quality group). It carries `fa5a9524`, `e650ac0d`, `ad39a776`, `1418898c`, `e75d452d`, `e3b10581`, `911d1649`, `94e330eb`, `4a62845c`, `d3f0de04` and `24f8c17d`: the fog pre-render and main picture are separate shader programs compiled in the background (`nebbiaPrograms.ts`, `KHR_parallel_shader_compile`), the wipe mask is drawn in WebGL2 (`nebbiaMaskGl.ts`, `nebbiaSegments.ts`), the building cache, 1/8-resolution fog layer, static noise texture, and the shader warm-up (`nebbiaShaderWarmup.ts`). Upstream measured a main-thread stall of about 7 s on the first switch to Nebbia on D3D11 before this. Local adaptations:
  - `prewarm` / `prewarmWhenIdle` are optional fields of the style's registry entry (`definition.ts`). Upstream runs them from `bootstrap.tsx` and `prewarmVisualizers.ts`; here `components/lyrics/stage/FoliaVisualizerPrewarm.tsx` (main window only, mounted beside `LyricStageMount`) calls `prewarmVisualizers.ts` once the page is idle, because the registry is not in the root bundle.
  - Nebbia's entry keeps Scopify's `tuningKind` and still has no glyph, command or beat-effect declarations; the host's song hand-over hook and `{ src }` image handling in `nebbiaGl.ts` are kept.
  - `ARRIVING_MARK` and the `drawn` state in `VisualizerNebbia.tsx` are not taken: they only serve upstream's preview thumbnails (`preview/frozenPicture.ts`), which Scopify does not have.

- `0be1b0c6` (Folia mainline merge of #999, 2026-11-03) — Machi's load and steady-state performance work, taken as a three-way merge of `machi/` (base `adf86215`, both sides formatted with Scopify's Prettier options). It carries `3b4f01a7` (Machi part), `65757f41`, `3c8970e3`, `9bbe9909`, `cb2f6a6c`, `29844d11` and `d44eb2f3`: scene switches no longer stall the main thread (`engine/programWarmup.ts` precompiles for the real render target and waits for `KHR_parallel_shader_compile`, the runtime is built in yielded steps, a scene change waits for its programs behind the black fade; upstream measured the longest cold-start task going from about 1.8 s to 50–85 ms), bloom and the horizontal light bar render at a quarter resolution and the full-resolution passes drop from five to two (`engine/fx/bloomPass.ts`), car clipping lives in the car's own shader, and the automatic degrade is triggered by the display's refresh interval and steps down supersampling and MSAA first (`degradeStatus.ts`, `engine/quality.ts`). Machi also gets the see-through player page (no sky when `background.transparent` is set). Local adaptations:
  - Resolution and anti-aliasing gain a "follow global" value (`MACHI_FOLLOW_GLOBAL`, shown as "Default" in the panel). Scopify has no global lyric canvas quality setting, so `renderQuality/lyricRenderQualityPin.ts` returns the default (1×, the style's own anti-aliasing) unless a pin is provided; `utils/lyricRenderQuality.ts` and the `LyricRenderQuality` types are copied unchanged. Old stored values that still equal the former defaults migrate to "follow global" (`MACHI_QUALITY_REVISION`), which draws the same picture.
  - Local fix, not upstream: the runtime's `wake()` no longer calls `clock.resync()` from inside `frame()`. OrbitControls fires `change` during the frame, while `raf` is 0, so upstream's `wake()` zeroes the next frame's delta on every frame the camera moves, and the rain, snow, traffic and signs freeze during a drag and its damping. Measured in the page with a 3 s drag: the ambient clock ran at 0.006 s per second before and 1.003 after.
  - Not taken: the global "Animation & performance" resolution / anti-aliasing setting and the "render" group of the other styles, mod tuning keys (`modKeys`), the GPU-analysis exclusion from the degrade check (`services/analysis/gpuActivity.ts`; Scopify has no beat or stem analysis), the global frame-rate cap in the screen key, and the degrade-count line in the panel. The panel, entry and tuning definition keep Scopify's host adaptations (`panelRows` controls and `defineVisualizerTuning` from `tuningRegistry`).

- `fa164a54` (Folia #1269), `dc80ecaa`, `8006b40f` and `0a84c516` add Metaphor and its word-tracking cuts. Scopify uses its existing lyric clock and audio level for motion, retains its own settings and quality controls, and uses lyric onsets for collisions.

- `c82aeb70` (Folia #1174) and cinema source at `bbbe74df` add the Cinema geometry, materials, and scene renderer. Scopify projects its existing lyric stage onto the screen and uses its cover palette for hall lighting.

- `3b91924f` (Folia v0.8.0) — selectively syncs `ab852b02` (Monet title outer `drop-shadow` so `line-clamp-2` no longer clips soft edges), `33b831a8` (daylight lights-off wall darkening on Lattice and Grid), `e16cf2ed`..`97beabc3` (RadioWall card two-phase back-reveal, cover unveil, 3D flip, and front focus settle), and `64feb29b` / `1d764aff` (progress bar chorus-start tick marker, source-attributed `chorusOrigin`, and `progressBarChorusMarker` toggle).

- `9eb512e24` (Folia v0.8.4 `tune` / 调谐) — adds the PixiJS ASCII-scene + floating pixel-lyric + interactive pixel-character visualizer under `components/visualizer/tune/`, including the Fusion Pixel 10px bitmap subset (`src/public/folia/tune/fusion-pixel-10px.fpx`, OFL licenses under `src/public/folia/tune/licenses/`, attribution in `NOTICE.md`) and OKLab/OKLCH color helpers (`utils/oklab.ts` and OKLCH exports in `utils/themeColorMath.ts`). Local adaptations:
  - Font asset is fetched from `/folia/tune/fusion-pixel-10px.fpx` instead of a Vite `?url` import, and dev hook checks use `process.env.NODE_ENV === "development"` so `@scopify/docs` (Next.js) compiles desktop renderer source cleanly.
  - Tunings live in `src/types/lyrics/folia/tune.ts` and `src/lib/lyrics/tuneTuning.ts`; `tune/tuning.ts` re-exports them under upstream names for the pure modules while exporting Scopify's `defineVisualizerTuning` adapter as default.
  - Folia's `beat_this` smart-beat integration is omitted because Scopify does not have it; `pace()` passes `beats: null`, `heard: now`, `lift: 1` and relies on `mood.ts`'s built-in bass-onset beat estimate.
  - Pixi initializes directly on `app.init({ preference: "webgl", ... })` via Scopify's `lib/lyrics/folia/loadPixi.ts` (checking `app.renderer.type !== pixi.RendererType.WEBGL`) without upstream's Pixi 8.21-only `makePixiContext`.
  - `TuneSettingsPanel.tsx` uses Scopify's `panelRows` controls (`PanelFrame`, `Group`, `Row`, `Segmented`, `PictureGrid`, `ToggleRow`) and `entry.tsx` uses `FoliaQuickChip` for character and scene cycling. `VisualizerHarmonyOverlay.tsx` exports `HARMONY_TOP_PX` for `reserveTop` calculation.

The copied source remains licensed under AGPL-3.0. See [LICENSE](./LICENSE). Scopify is also distributed under AGPL-3.0.

## Included

- all fifteen registered lyric visualizers and their tuning panels
- all six registered visualizer backgrounds and their settings panels
- shared renderer, shell, subtitle, timing, font, color, and lyric helpers
- Folia's top-level theme CSS-variable builder (`buildAppStyle.ts`)
- Cappella built-in avatar and emoji assets
- Folia floating playback controls, progress bar, and chrome auto-hide hook
- Folia i18n initialization and locale dictionaries

## Host adaptations

- Vite `import.meta.glob` registries are explicit static registries containing the same pinned entries, tunings, and assets so Next.js can bundle them.
- Vite development checks use `process.env.NODE_ENV`.
- Browser-only chrome preference reads are guarded during Next.js server rendering.
- Folia's visualizer overlay scrollbar rules live in Scopify's global stylesheet because Next.js owns global CSS loading.
- Scrollable Folia settings and timeline panes use that shared overlay class so the pinned 6px translucent scrollbar also works in the host shell.
- The preview-only native-blur warning no longer reads Folia's application-wide settings store. Renderer and settings behavior is otherwise unchanged.
- The common Visual Settings panel accepts an optional host theme-control slot; Scopify supplies its Lyric Stage Theme Library there while preserving Folia's original preset control as the fallback.
- Locale dictionaries include host labels for the Lyric Stage-only Theme Library.
- Scopify supplies lyrics, playback time, audio bands, metadata, and transport callbacks through a separate adapter outside this directory.
- Scopify exposes Nomand's daylight sampling rule through a small pure helper so the host can regression-test light and dark behavior without mounting WebGL.
- Sonnet keeps Folia's lazy Pixi v8 runtime and full scene/tuning implementation; Scopify adapts its i18n keys, persists its tuning bundle, and owns the one-time performance-warning dialog at the host boundary.
- Tempera keeps Folia's lazy Pixi runtime and deterministic composition engine; Scopify persists image blobs in the existing `scopify-folia-stage` asset store and keeps only normalized placement descriptors in the synced tuning bundle.
- Facet is a Scopify background, not an upstream one: its entry lives under `backgrounds/facet/`, and its runtime, hook and CC BY-NC-SA shaders live outside this directory (`lib/lyrics/facet/`, `hooks/lyrics/useFacetBackground.ts`, `public/folia/facet/`).
- `FloatingPlayerControls` stops painting and stops layout projection once it has faded out, so the idle stage does not repaint a blurred bar nobody can see.

`.vendor-closure.ps1` records and reproduces the source dependency closure. Any upstream refresh must record the reviewed commit above and review every host adaptation against that snapshot.
