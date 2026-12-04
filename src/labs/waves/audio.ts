import { clamp } from '../../core/math';

export class WaveAudioSynth {
  private ctx: AudioContext | null = null;
  private osc: OscillatorNode | null = null;
  private gain: GainNode | null = null;
  private active = false;

  enable(): void {
    if (this.active) return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.value = 260;

      filter.type = 'lowpass';
      filter.frequency.value = 1100;

      gain.gain.value = 0.0001;

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();

      this.osc = osc;
      this.gain = gain;
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    this.active = true;
  }

  update(frequencyHzParam: number, probeRms: number, running: boolean): void {
    if (!this.active || !this.ctx || !this.osc || !this.gain) return;
    const now = this.ctx.currentTime;
    const targetFreq = 140 + clamp(frequencyHzParam, 0.8, 8) * 68;
    const targetGain = running ? clamp(probeRms * 0.14, 0.002, 0.12) : 0.0001;
    this.osc.frequency.setTargetAtTime(targetFreq, now, 0.04);
    this.gain.gain.setTargetAtTime(targetGain, now, 0.05);
  }

  disable(): void {
    this.active = false;
    if (this.ctx && this.gain) {
      this.gain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.04);
    }
  }

  dispose(): void {
    this.disable();
    if (this.osc) {
      try {
        this.osc.stop();
      } catch {
        // Ignore already stopped oscillator
      }
      this.osc.disconnect();
    }
    if (this.ctx) {
      void this.ctx.close();
    }
    this.ctx = null;
    this.osc = null;
    this.gain = null;
  }
}
