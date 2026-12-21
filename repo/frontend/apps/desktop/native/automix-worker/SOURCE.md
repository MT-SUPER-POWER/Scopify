# AutoMix Worker Source Attribution

This standalone subprocess crate (`repo/frontend/apps/desktop/native/automix-worker`) runs optional, short-lived ONNX inference for Scopify AutoMix P2.5 enhancers and exits immediately after emitting a compact JSON result so all model memory returns to the OS.

## License & Provenance

- **Scopify** (`AGPL-3.0`): overall integration, stdin/stdout protocol, build scripts, and packaging hooks.
- **SPlayer-Next** (`AGPL-3.0`, `https://github.com/SPlayer-Dev/SPlayer-Next`): dynamic ONNX Runtime (`ort` `load-dynamic`) loading pattern, DirectML-to-CPU fallback, and `peak_memory()` process RSS reporting.
- **HyPlayer** (`MIT`, reference specs from `BeatThisAnalyzer.cs`, `SKeyAnalyzer.cs`, `MdxVocalAnalyzer.cs`): preprocessing and postprocessing algorithm specifications.
- **Upstream optional models (NOT bundled in source or installers; downloaded strictly on user demand):**
  - `CPJKU/beat_this` (`MIT`) via `musetric/beat-this-onnx` — beat & downbeat refinement.
  - `deezer/skey` (`MIT`) via `aaatmy/skey-onnx` — musical key & Camelot detection.
  - `UVR MDX-Net` (`MIT`) via `Blane187/all_public_uvr_models` — timeline-only vocal activity ratio curve (never outputs audio stems).
