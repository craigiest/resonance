// Records the mic input in blocks and posts them to the page with the context frame of the first sample.
class Recorder extends AudioWorkletProcessor {
  constructor() {
    super();
    this.recording = false;
    this.buf = new Float32Array(4096);
    this.n = 0;
    this.startFrame = 0;
    this.port.onmessage = e => {
      if (e.data === 'start') { this.recording = true; this.n = 0; }
      if (e.data === 'stop') { this.flush(); this.recording = false; }
    };
  }
  flush() {
    if (this.n > 0) {
      this.port.postMessage({ frame: this.startFrame, data: this.buf.slice(0, this.n) });
      this.n = 0;
    }
  }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (!this.recording || !ch) return true;
    for (let i = 0; i < ch.length; i++) {
      if (this.n === 0) this.startFrame = currentFrame + i;
      this.buf[this.n++] = ch[i];
      if (this.n === this.buf.length) this.flush();
    }
    return true;
  }
}
registerProcessor('recorder', Recorder);
