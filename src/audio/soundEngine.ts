/**
 * 100% procedural Web Audio API soundscape:
 * - Soft PC fan breeze + ambient hum
 * - Train electric motor & rail cadence scaled by active train speed
 * - Brass dual-tone horn, switch relay clack, and pedestrian crossing bell
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private trainsGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private fanGain: GainNode | null = null;
  private railGain: GainNode | null = null;
  private railOsc: OscillatorNode | null = null;

  muted = true;
  masterVolume = 0.7;
  trainsVolume = 0.8;
  ambienceVolume = 0.6;

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    const ctx = new AudioCtx();
    const master = ctx.createGain();
    const trains = ctx.createGain();
    const ambience = ctx.createGain();

    master.gain.value = this.muted ? 0 : this.masterVolume;
    trains.gain.value = this.trainsVolume;
    ambience.gain.value = this.ambienceVolume;

    trains.connect(master);
    ambience.connect(master);
    master.connect(ctx.destination);

    // Filtered pink-like noise for PC cooling fan ambience
    const bufferLen = ctx.sampleRate * 2;
    const noiseBuf = ctx.createBuffer(1, bufferLen, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    let b0 = 0;
    for (let i = 0; i < bufferLen; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.96 * b0 + 0.04 * white;
      data[i] = b0 * 0.8;
    }

    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = noiseBuf;
    noiseSrc.loop = true;

    const fanFilter = ctx.createBiquadFilter();
    fanFilter.type = 'lowpass';
    fanFilter.frequency.value = 240;

    const fanGain = ctx.createGain();
    fanGain.gain.value = 0.14;

    noiseSrc.connect(fanFilter);
    fanFilter.connect(fanGain);
    fanGain.connect(ambience);
    noiseSrc.start();

    // Subtle train traction motor hum
    const railOsc = ctx.createOscillator();
    railOsc.type = 'triangle';
    railOsc.frequency.value = 92;

    const railFilter = ctx.createBiquadFilter();
    railFilter.type = 'lowpass';
    railFilter.frequency.value = 260;

    const railGain = ctx.createGain();
    railGain.gain.value = 0.0;

    railOsc.connect(railFilter);
    railFilter.connect(railGain);
    railGain.connect(trains);
    railOsc.start();

    this.ctx = ctx;
    this.masterGain = master;
    this.trainsGain = trains;
    this.ambienceGain = ambience;
    this.fanGain = fanGain;
    this.railGain = railGain;
    this.railOsc = railOsc;
    return ctx;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (!this.muted) {
      const ctx = this.ensureContext();
      if (ctx && ctx.state === 'suspended') {
        void ctx.resume();
      }
    }
    this.applyVolumes();
    return !this.muted;
  }

  setVolumes(master: number, trains: number, ambience: number): void {
    this.masterVolume = master;
    this.trainsVolume = trains;
    this.ambienceVolume = ambience;
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.masterGain || !this.trainsGain || !this.ambienceGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.masterVolume, now, 0.05);
    this.trainsGain.gain.setTargetAtTime(this.trainsVolume, now, 0.05);
    this.ambienceGain.gain.setTargetAtTime(this.ambienceVolume, now, 0.05);
  }

  update(avgTrainSpeed: number, fanRpmMultiplier: number, paused: boolean): void {
    if (!this.ctx || this.muted || !this.fanGain || !this.railGain || !this.railOsc) return;
    const now = this.ctx.currentTime;
    this.fanGain.gain.setTargetAtTime(0.08 + fanRpmMultiplier * 0.06, now, 0.2);

    const speedFactor = paused ? 0 : Math.min(1, avgTrainSpeed / 2.8);
    this.railGain.gain.setTargetAtTime(speedFactor * 0.055, now, 0.15);
    this.railOsc.frequency.setTargetAtTime(75 + speedFactor * 65, now, 0.15);
  }

  playHorn(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.trainsGain) return;
    const now = ctx.currentTime;

    for (const freq of [392, 493.88]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1150;

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.09, now + 0.06);
      gain.gain.setValueAtTime(0.08, now + 0.42);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.72);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.trainsGain);
      osc.start(now);
      osc.stop(now + 0.76);
    }
  }

  playSwitchClack(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.trainsGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(65, now + 0.08);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

    osc.connect(gain);
    gain.connect(this.trainsGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  playCrossingBell(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.ambienceGain) return;
    const now = ctx.currentTime;

    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.28;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1240, t);
      gain.gain.setValueAtTime(0.08, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain);
      gain.connect(this.ambienceGain);
      osc.start(t);
      osc.stop(t + 0.24);
    }
  }
}
