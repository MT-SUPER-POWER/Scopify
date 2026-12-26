importScripts("./vendor/afp.wasm.js", "./vendor/afp.js");

self.onmessage = async (event) => {
  const { id, samples } = event.data ?? {};
  if (typeof id !== "number" || !(samples instanceof Float32Array)) {
    return;
  }
  try {
    const fingerprint = await globalThis.GenerateFP(samples);
    self.postMessage({ id, fingerprint });
  } catch (error) {
    self.postMessage({
      id,
      error: error instanceof Error ? error.message : String(error),
    });
  }
};
