// Records the live output with the audio-clock frame of every block, so live
// onsets can be compared with the scheduled grid and with an offline render.
class Recorder extends AudioWorkletProcessor {
  constructor() {
    super();
    this.on = false;
    this.port.onmessage = (e) => { this.on = e.data; };
  }
  process(inputs) {
    const x = inputs[0] && inputs[0][0];
    if (this.on && x) this.port.postMessage({ frame: currentFrame, data: x.slice(0) });
    return true;
  }
}
registerProcessor('recorder', Recorder);
