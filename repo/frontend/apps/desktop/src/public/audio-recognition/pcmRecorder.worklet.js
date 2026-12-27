class ScopifyPcmRecorderProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.frameSize = options.processorOptions.frameSize;
    this.remaining = options.processorOptions.frameCount;
    this.frame = new Float32Array(this.frameSize);
    this.offset = 0;
  }

  process(inputs) {
    if (this.remaining === 0) return false;
    const channels = inputs[0];
    if (!channels?.[0]) return true;

    // 跨处理块保留余数，凑齐一帧再交给渲染进程降采样。
    for (let i = 0; i < channels[0].length; i++) {
      let mono = 0;
      for (let ch = 0; ch < channels.length; ch++) {
        mono += channels[ch][i];
      }
      this.frame[this.offset++] = mono / channels.length;
      if (this.offset === this.frameSize) {
        const endTime = currentTime + (i + 1) / sampleRate;
        this.port.postMessage({ chunk: this.frame, endTime }, [this.frame.buffer]);
        // 在音频线程截断，主线程繁忙时也不多采一帧。
        this.remaining--;
        if (this.remaining === 0) return false;
        this.frame = new Float32Array(this.frameSize);
        this.offset = 0;
      }
    }
    return true;
  }
}

registerProcessor("scopify-pcm-recorder", ScopifyPcmRecorderProcessor);
