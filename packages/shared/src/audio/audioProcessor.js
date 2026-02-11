const DEFAULT_SAMPLE_RATE = 16000;

export const toArrayBuffer = (input) => {
  if (!input) {
    return null;
  }
  if (input instanceof ArrayBuffer) {
    return input;
  }
  if (ArrayBuffer.isView(input)) {
    return input.buffer.slice(input.byteOffset, input.byteOffset + input.byteLength);
  }
  return null;
};

export const isNonEmptyBuffer = (buffer) =>
  buffer instanceof ArrayBuffer && buffer.byteLength > 0;

function isWavBuffer(buffer) {
  if (buffer.byteLength < 12) {
    return false;
  }
  const view = new DataView(buffer);
  const riff =
    String.fromCharCode(view.getUint8(0)) +
    String.fromCharCode(view.getUint8(1)) +
    String.fromCharCode(view.getUint8(2)) +
    String.fromCharCode(view.getUint8(3));
  const wave =
    String.fromCharCode(view.getUint8(8)) +
    String.fromCharCode(view.getUint8(9)) +
    String.fromCharCode(view.getUint8(10)) +
    String.fromCharCode(view.getUint8(11));
  return riff === "RIFF" && wave === "WAVE";
}

function decodePcm16(buffer, audioContext, sampleRate) {
  const pcm = new Int16Array(buffer);
  const audioBuffer = audioContext.createBuffer(1, pcm.length, sampleRate);
  const channel = audioBuffer.getChannelData(0);
  for (let i = 0; i < pcm.length; i += 1) {
    channel[i] = pcm[i] / 0x8000;
  }
  return audioBuffer;
}

export class AudioProcessor {
  constructor({ sampleRate = DEFAULT_SAMPLE_RATE } = {}) {
    this.sampleRate = sampleRate;
    this.audioContext = null;
    this.playingSources = [];
    this.stopRequested = false;
  }

  initialize() {
    if (!this.audioContext) {
      this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
      this.analyser = this.audioContext.createAnalyser();
      this.analyser.fftSize = 256;
    }
  }

  isReady() {
    return this.audioContext && this.audioContext.state === "running";
  }

  async resume() {
    this.initialize();
    if (this.audioContext.state === "suspended") {
      await this.audioContext.resume();
    }
    return this.isReady();
  }

  stop() {
    this.stopRequested = true;
    this.playingSources.forEach((source) => {
      try {
        source.stop();
      } catch (error) {
        // Ignore stop errors for ended sources.
      }
    });
    this.playingSources = [];
  }

  getVolume() {
    if (!this.analyser) return 0;
    const dataArray = new Uint8Array(this.analyser.frequencyBinCount);
    this.analyser.getByteTimeDomainData(dataArray);
    
    let sum = 0;
    for(let i = 0; i < dataArray.length; i++) {
      const v = (dataArray[i] - 128) / 128;
      sum += v * v;
    }
    return Math.sqrt(sum / dataArray.length);
  }

  async decodeBuffer(buffer) {
    this.initialize();
    const arrayBuffer = buffer instanceof ArrayBuffer ? buffer : buffer.buffer.slice(0);
    if (isWavBuffer(arrayBuffer)) {
      return this.audioContext.decodeAudioData(arrayBuffer.slice(0));
    }
    return decodePcm16(arrayBuffer, this.audioContext, this.sampleRate);
  }

  async getAudioDuration(buffer) {
    const audioBuffer = await this.decodeBuffer(buffer);
    return audioBuffer.duration;
  }

  async play(buffers, onEnd) {
    if (!buffers || buffers.length === 0) {
      return;
    }
    await this.resume();
    this.stop();
    this.stopRequested = false;

    for (const buffer of buffers) {
      if (this.stopRequested) {
        break;
      }
      const audioBuffer = await this.decodeBuffer(buffer);
      await this.playAudioBuffer(audioBuffer);
    }

    if (onEnd) {
      onEnd();
    }
  }

  playAudioBuffer(audioBuffer) {
    return new Promise((resolve) => {
      const source = this.audioContext.createBufferSource();
      source.buffer = audioBuffer;
      // Connect: Source -> Analyser -> Destination
      source.connect(this.analyser);
      this.analyser.connect(this.audioContext.destination);
      
      source.onended = () => {
        this.playingSources = this.playingSources.filter((item) => item !== source);
        resolve();
      };
      this.playingSources.push(source);
      source.start();
    });
  }
}
