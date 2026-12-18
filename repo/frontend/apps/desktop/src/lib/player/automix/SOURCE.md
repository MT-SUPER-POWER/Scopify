# Automix

The decision, execution and evidence layers of the playback transition (tempo and beat grid, transition choosing and planning, stem gestures, the Web Audio crossfade graph, the session state machine) and the Beat This! WebGPU runtime come from [Folia 72aba91dc](https://github.com/chthollyphile/folia-major/tree/72aba91dc) (`src/services/automix`, `src/services/analysis`) under AGPL-3.0. Folia's `README.md` and `MODELS.md` there are the authority for every threshold, curve shape and numerical contract; they are ported verbatim and must not be tuned here. Beat This! preprocessing (22050 Hz, n_fft 1024, hop 441, Slaney mel 30–11000 Hz, `log1p(1000x)`, 1500-frame chunks, 6-frame border) is the checkpoint's training contract.

Scopify supplies the adapters: `analysisGpu.worker.ts` (one WebGPU device for both models), `analysisGpu.ts` (serial priority queue), `trackBytes.ts`, `profileService.ts` and `stems.ts`. The htdemucs runtime, GPU pacing and stem pass are reused from `../stemMixer/folia/`.

The two models are fetched at run time from `scopify-models://models/` and their packed exports are checked against their trailer and manifest. Beat This! is [MIT](./LICENSE.beat_this); htdemucs is based on [Meta's Demucs](https://github.com/facebookresearch/demucs) ([MIT](../stemMixer/folia/LICENSE.demucs)).
