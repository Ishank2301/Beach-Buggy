import { SimEvent } from './types';

export class TropicalAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private driftGain: GainNode | null = null;
  private driftSource: AudioBufferSourceNode | null = null;
  private muted = false;
  private active = false;

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.32;
      this.masterGain.connect(this.ctx.destination);

      // Continuous dune-buggy engine rumble
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 55;

      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 240;

      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;

      this.engineOsc.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.masterGain);
      this.engineOsc.start();

      // Continuous sand-drift noise channel
      const noiseBuf = this.ctx.createBuffer(1, this.ctx.sampleRate * 1.5, this.ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.driftSource = this.ctx.createBufferSource();
      this.driftSource.buffer = noiseBuf;
      this.driftSource.loop = true;

      const driftFilter = this.ctx.createBiquadFilter();
      driftFilter.type = 'bandpass';
      driftFilter.frequency.value = 1100;
      driftFilter.Q.value = 0.9;

      this.driftGain = this.ctx.createGain();
      this.driftGain.gain.value = 0;

      this.driftSource.connect(driftFilter);
      driftFilter.connect(this.driftGain);
      this.driftGain.connect(this.masterGain);
      this.driftSource.start();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.32, this.ctx.currentTime, 0.03);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setActive(active: boolean): void {
    this.active = active;
    if (!active && this.ctx && this.engineGain && this.driftGain) {
      this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.06);
      this.driftGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    }
  }

  public updateEngine(speed: number, isBoosting: boolean, isDrifting: boolean): void {
    if (!this.ctx || !this.engineOsc || !this.engineGain || !this.engineFilter || !this.driftGain) {
      return;
    }
    const now = this.ctx.currentTime;
    if (!this.active || this.muted) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.06);
      this.driftGain.gain.setTargetAtTime(0, now, 0.05);
      return;
    }

    const ratio = Math.min(1.4, Math.abs(speed) / 42);
    const freq = 52 + ratio * 115 + (isBoosting ? 42 : 0);
    this.engineOsc.frequency.setTargetAtTime(freq, now, 0.05);
    this.engineFilter.frequency.setTargetAtTime(220 + ratio * 520 + (isBoosting ? 450 : 0), now, 0.06);
    this.engineGain.gain.setTargetAtTime(0.08 + Math.min(0.14, ratio * 0.12), now, 0.06);

    this.driftGain.gain.setTargetAtTime(isDrifting ? 0.11 : 0, now, 0.05);
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType = 'triangle',
    vol = 0.25,
    delay = 0,
  ): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    const jitter = 0.94 + Math.random() * 0.12;
    osc.frequency.setValueAtTime(freqStart * jitter, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd * jitter), now + duration);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public handleEvent(ev: SimEvent): void {
    if (!this.ctx || this.muted) return;
    if (!ev.isPlayer && ev.type !== 'countdown' && ev.type !== 'hit_impact') return;

    switch (ev.type) {
      case 'countdown':
        if (ev.value === 0) {
          this.playTone(880, 1174, 0.34, 'triangle', 0.36);
          this.playTone(587, 880, 0.32, 'sine', 0.25);
        } else {
          this.playTone(440, 440, 0.16, 'triangle', 0.26);
        }
        break;
      case 'coin':
        this.playTone(987, 1318, 0.14, 'sine', 0.22);
        this.playTone(1318, 1760, 0.16, 'triangle', 0.16, 0.055);
        break;
      case 'item_pickup':
        this.playTone(523, 784, 0.12, 'triangle', 0.24);
        this.playTone(659, 1046, 0.16, 'triangle', 0.24, 0.07);
        this.playTone(784, 1318, 0.2, 'sine', 0.22, 0.14);
        break;
      case 'boost_pad':
      case 'drift_boost':
        this.playTone(260, 740, 0.28, 'sawtooth', 0.18);
        this.playTone(520, 1040, 0.25, 'triangle', 0.16, 0.04);
        break;
      case 'nitro':
        this.playTone(180, 880, 0.48, 'sawtooth', 0.24);
        this.playTone(360, 1280, 0.42, 'triangle', 0.2, 0.05);
        break;
      case 'shield':
        this.playTone(440, 880, 0.3, 'sine', 0.22);
        this.playTone(660, 1320, 0.35, 'sine', 0.18, 0.06);
        break;
      case 'coconut_fire':
        this.playTone(320, 110, 0.18, 'square', 0.2);
        break;
      case 'crabtrap_drop':
        this.playTone(280, 180, 0.14, 'triangle', 0.22);
        break;
      case 'hit_impact':
        this.playTone(160, 42, 0.32, 'sawtooth', ev.isPlayer ? 0.34 : 0.16);
        this.playTone(220, 65, 0.24, 'square', ev.isPlayer ? 0.22 : 0.1);
        break;
      case 'shield_block':
        this.playTone(620, 960, 0.2, 'sine', 0.28);
        break;
      case 'jump':
        this.playTone(240, 560, 0.24, 'sine', 0.2);
        break;
      case 'land':
        this.playTone(130, 55, 0.14, 'triangle', 0.22);
        break;
      case 'lap':
        this.playTone(523, 523, 0.12, 'triangle', 0.25);
        this.playTone(659, 659, 0.12, 'triangle', 0.25, 0.1);
        this.playTone(784, 1046, 0.28, 'triangle', 0.28, 0.2);
        break;
      case 'finish':
        // Bright tropical marimba celebration chord arpeggio!
        this.playTone(523, 523, 0.16, 'triangle', 0.28, 0);
        this.playTone(659, 659, 0.16, 'triangle', 0.28, 0.1);
        this.playTone(784, 784, 0.16, 'triangle', 0.28, 0.2);
        this.playTone(1046, 1046, 0.42, 'triangle', 0.32, 0.32);
        break;
    }
  }

  public dispose(): void {
    try {
      this.engineOsc?.stop();
      this.driftSource?.stop();
      void this.ctx?.close();
    } catch {
      // Ignore already closed
    }
    this.ctx = null;
  }
}
