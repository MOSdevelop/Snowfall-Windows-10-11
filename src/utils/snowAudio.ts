// Procedural Web Audio API winter wind and soft celesta chimes engine

class WinterAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseSource: AudioBufferSourceNode | null = null;
  private filterNode: BiquadFilterNode | null = null;
  private lfoOsc: OscillatorNode | null = null;
  private chimeInterval: number | null = null;
  private isPlaying = false;
  private volume = 0.35;

  public start(initialVolume?: number): void {
    if (this.isPlaying) return;
    if (typeof initialVolume === 'number') {
      this.volume = initialVolume;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    const now = this.ctx.currentTime;
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.setValueAtTime(0.001, now);
    this.masterGain.gain.exponentialRampToValueAtTime(Math.max(0.01, this.volume * 0.55), now + 1.2);
    this.masterGain.connect(this.ctx.destination);

    // Filtered pink-ish wind noise buffer
    const bufferSize = this.ctx.sampleRate * 4;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.04;
    }

    this.noiseSource = this.ctx.createBufferSource();
    this.noiseSource.buffer = buffer;
    this.noiseSource.loop = true;

    this.filterNode = this.ctx.createBiquadFilter();
    this.filterNode.type = 'bandpass';
    this.filterNode.frequency.setValueAtTime(340, now);
    this.filterNode.Q.setValueAtTime(1.8, now);

    // Slow wind modulation LFO
    this.lfoOsc = this.ctx.createOscillator();
    this.lfoOsc.type = 'sine';
    this.lfoOsc.frequency.setValueAtTime(0.11, now);
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.setValueAtTime(170, now);
    this.lfoOsc.connect(lfoGain);
    lfoGain.connect(this.filterNode.frequency);

    this.noiseSource.connect(this.filterNode);
    this.filterNode.connect(this.masterGain);

    this.noiseSource.start(now);
    this.lfoOsc.start(now);

    this.isPlaying = true;
    this.scheduleChimes();
  }

  private scheduleChimes(): void {
    // Minor-pentatonic winter celesta notes (C5, Eb5, F5, G5, Bb5, C6)
    const freqs = [523.25, 622.25, 698.46, 783.99, 932.33, 1046.5];
    const playNote = () => {
      if (!this.isPlaying || !this.ctx || !this.masterGain) return;
      if (Math.random() > 0.65) return;

      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const noteGain = this.ctx.createGain();
      const freq = freqs[Math.floor(Math.random() * freqs.length)];

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);

      noteGain.gain.setValueAtTime(0.0001, now);
      noteGain.gain.exponentialRampToValueAtTime(0.09, now + 0.03);
      noteGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.8);

      osc.connect(noteGain);
      noteGain.connect(this.masterGain);

      osc.start(now);
      osc.stop(now + 2.9);
    };

    this.chimeInterval = window.setInterval(playNote, 2400);
  }

  public setVolume(val: number): void {
    this.volume = Math.max(0, Math.min(1, val));
    if (this.ctx && this.masterGain && this.isPlaying) {
      this.masterGain.gain.setTargetAtTime(Math.max(0.001, this.volume * 0.55), this.ctx.currentTime, 0.08);
    }
  }

  public setWindIntensity(windSpeed: number): void {
    if (this.ctx && this.filterNode && this.isPlaying) {
      const targetFreq = 240 + Math.min(10, Math.abs(windSpeed)) * 42;
      this.filterNode.frequency.setTargetAtTime(targetFreq, this.ctx.currentTime, 0.25);
    }
  }

  public stop(): void {
    if (!this.isPlaying) return;
    this.isPlaying = false;

    if (this.chimeInterval !== null) {
      clearInterval(this.chimeInterval);
      this.chimeInterval = null;
    }

    try {
      this.noiseSource?.stop();
      this.lfoOsc?.stop();
      this.noiseSource?.disconnect();
      this.lfoOsc?.disconnect();
      this.filterNode?.disconnect();
      this.masterGain?.disconnect();
    } catch {
      // Ignore already stopped audio nodes
    }

    this.noiseSource = null;
    this.lfoOsc = null;
    this.filterNode = null;
    this.masterGain = null;
  }
}

export const winterAudio = new WinterAudioEngine();
