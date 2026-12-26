class ScopifyPcmRecorderProcessor extends AudioWorkletProcessor {
  process(inputs) {
    const input = inputs[0];
    if (!input || input.length === 0) return true;
    const channel0 = input[0];
    if (!channel0 || channel0.length === 0) return true;

    const length = channel0.length;
    const mono = new Float32Array(length);
    const channelCount = input.length;

    if (channelCount === 1) {
      mono.set(channel0);
    } else {
      for (let ch = 0; ch < channelCount; ch++) {
        const channel = input[ch];
        if (!channel) continue;
        for (let i = 0; i < length; i++) {
          mono[i] += channel[i] ?? 0;
        }
      }
      const scale = 1 / channelCount;
      for (let i = 0; i < length; i++) {
        mono[i] *= scale;
      }
    }

    let sumSquares = 0;
    for (let i = 0; i < length; i++) {
      const sample = mono[i];
      sumSquares += sample * sample;
    }
    const rms = Math.sqrt(sumSquares / length);

    this.port.postMessage({ chunk: mono, rms }, [mono.buffer]);
    return true;
  }
}

registerProcessor("scopify-pcm-recorder", ScopifyPcmRecorderProcessor);
