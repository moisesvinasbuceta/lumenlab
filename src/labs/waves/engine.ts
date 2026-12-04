import { clamp } from '../../core/math';

export type WaveTool = 'pulse' | 'wall' | 'erase' | 'probe';

export type WaveSceneId = 'interference' | 'double-slit' | 'doppler' | 'cavity';

export type WavesParams = {
  scene: WaveSceneId;
  tool: WaveTool;
  frequency: number;
  waveSpeed: number;
  damping: number;
  amplitude: number;
  audioEnabled: boolean;
};

export type WaveEmitter = {
  x: number;
  y: number;
  phaseOffset: number;
  vx: number;
  vy: number;
};

export type WavesMetrics = {
  probeAmplitude: number;
  probeRms: number;
  wavelengthPx: number;
  fieldEnergy: number;
  waveform: number[];
  probeX: number;
  probeY: number;
};

export const WAVES_DEFAULT_PARAMS: WavesParams = {
  scene: 'double-slit',
  tool: 'pulse',
  frequency: 3.2,
  waveSpeed: 0.44,
  damping: 0.996,
  amplitude: 1.0,
  audioEnabled: false,
};

export class WavesEngine {
  readonly cols: number;
  readonly rows: number;
  private uPrev: Float32Array;
  private uCurr: Float32Array;
  private uNext: Float32Array;
  private walls: Uint8Array;
  private sponge: Float32Array;
  private imageData: ImageData | null = null;
  private offscreen: HTMLCanvasElement | null = null;
  private offCtx: CanvasRenderingContext2D | null = null;

  emitters: WaveEmitter[] = [];
  probeX = 0.76;
  probeY = 0.5;

  private simTime = 0;
  private waveform: number[] = new Array(120).fill(0);
  private waveCursor = 0;
  private lastProbeValue = 0;

  constructor(cols = 224, rows = 140) {
    this.cols = cols;
    this.rows = rows;
    const size = cols * rows;
    this.uPrev = new Float32Array(size);
    this.uCurr = new Float32Array(size);
    this.uNext = new Float32Array(size);
    this.walls = new Uint8Array(size);
    this.sponge = new Float32Array(size);
    this.buildSpongeLayer();
    this.loadScene('double-slit');
  }

  private buildSpongeLayer(): void {
    const margin = 12;
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++) {
        const dx = Math.min(x, this.cols - 1 - x);
        const dy = Math.min(y, this.rows - 1 - y);
        const edgeDist = Math.min(dx, dy);
        if (edgeDist < margin) {
          const ratio = (margin - edgeDist) / margin;
          this.sponge[y * this.cols + x] = 1 - 0.14 * ratio * ratio;
        } else {
          this.sponge[y * this.cols + x] = 1;
        }
      }
    }
  }

  clearField(): void {
    this.uPrev.fill(0);
    this.uCurr.fill(0);
    this.uNext.fill(0);
    this.waveform.fill(0);
    this.simTime = 0;
  }

  clearWalls(): void {
    this.walls.fill(0);
  }

  loadScene(scene: WaveSceneId): void {
    this.clearField();
    this.clearWalls();

    if (scene === 'interference') {
      this.emitters = [
        { x: 0.32, y: 0.36, phaseOffset: 0, vx: 0, vy: 0 },
        { x: 0.32, y: 0.64, phaseOffset: 0, vx: 0, vy: 0 },
      ];
      this.probeX = 0.74;
      this.probeY = 0.5;
    } else if (scene === 'double-slit') {
      this.emitters = [{ x: 0.17, y: 0.5, phaseOffset: 0, vx: 0, vy: 0 }];
      this.probeX = 0.78;
      this.probeY = 0.5;

      const wallX = Math.floor(this.cols * 0.44);
      const slit1Y = Math.floor(this.rows * 0.39);
      const slit2Y = Math.floor(this.rows * 0.61);
      const halfSlit = 5;

      for (let y = 8; y < this.rows - 8; y++) {
        const inSlit1 = Math.abs(y - slit1Y) <= halfSlit;
        const inSlit2 = Math.abs(y - slit2Y) <= halfSlit;
        if (!inSlit1 && !inSlit2) {
          for (let dx = -1; dx <= 1; dx++) {
            this.walls[y * this.cols + wallX + dx] = 1;
          }
        }
      }
    } else if (scene === 'doppler') {
      this.emitters = [{ x: 0.2, y: 0.5, phaseOffset: 0, vx: 0.095, vy: 0 }];
      this.probeX = 0.76;
      this.probeY = 0.5;
    } else if (scene === 'cavity') {
      this.emitters = [{ x: 0.36, y: 0.5, phaseOffset: 0, vx: 0, vy: 0 }];
      this.probeX = 0.64;
      this.probeY = 0.5;

      const left = Math.floor(this.cols * 0.22);
      const right = Math.floor(this.cols * 0.78);
      const top = Math.floor(this.rows * 0.2);
      const bottom = Math.floor(this.rows * 0.8);

      for (let x = left; x <= right; x++) {
        for (let t = 0; t < 2; t++) {
          this.walls[(top + t) * this.cols + x] = 1;
          this.walls[(bottom - t) * this.cols + x] = 1;
        }
      }
      for (let y = top; y <= bottom; y++) {
        for (let t = 0; t < 2; t++) {
          this.walls[y * this.cols + left + t] = 1;
          this.walls[y * this.cols + right - t] = 1;
        }
      }
    }
  }

  injectPulse(nx: number, ny: number, strength = 1.65): void {
    const cx = Math.floor(clamp(nx, 0.04, 0.96) * (this.cols - 1));
    const cy = Math.floor(clamp(ny, 0.04, 0.96) * (this.rows - 1));
    const radius = 5;
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const x = cx + dx;
        const y = cy + dy;
        if (x <= 1 || x >= this.cols - 2 || y <= 1 || y >= this.rows - 2) continue;
        const idx = y * this.cols + x;
        if (this.walls[idx]) continue;
        const dist2 = dx * dx + dy * dy;
        if (dist2 <= radius * radius) {
          const bell = Math.exp(-dist2 / (radius * 1.3));
          this.uCurr[idx] += strength * bell;
        }
      }
    }
  }

  paintWall(nx: number, ny: number, erase: boolean, radiusCells = 2.4): void {
    const cx = Math.floor(clamp(nx, 0.02, 0.98) * (this.cols - 1));
    const cy = Math.floor(clamp(ny, 0.02, 0.98) * (this.rows - 1));
    const r = Math.ceil(radiusCells);
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > radiusCells * radiusCells) continue;
        const x = cx + dx;
        const y = cy + dy;
        if (x <= 2 || x >= this.cols - 3 || y <= 2 || y >= this.rows - 3) continue;
        const idx = y * this.cols + x;
        this.walls[idx] = erase ? 0 : 1;
        if (!erase) {
          this.uCurr[idx] = 0;
          this.uPrev[idx] = 0;
        }
      }
    }
  }

  setProbe(nx: number, ny: number): void {
    this.probeX = clamp(nx, 0.05, 0.95);
    this.probeY = clamp(ny, 0.05, 0.95);
  }

  step(params: WavesParams, substeps = 2): void {
    const c = clamp(params.waveSpeed, 0.15, 0.65);
    const c2 = c * c;
    const damp = clamp(params.damping, 0.96, 0.9995);
    const cols = this.cols;
    const rows = this.rows;

    for (let s = 0; s < substeps; s++) {
      this.simTime += 0.028;

      // Update moving emitters (e.g. Doppler scene) and inject harmonic sources
      for (const emitter of this.emitters) {
        if (emitter.vx !== 0 || emitter.vy !== 0) {
          emitter.x += emitter.vx * 0.016;
          emitter.y += emitter.vy * 0.016;
          if (emitter.x > 0.86) emitter.x = 0.14;
          if (emitter.x < 0.14) emitter.x = 0.86;
        }

        const ex = Math.floor(emitter.x * (cols - 1));
        const ey = Math.floor(emitter.y * (rows - 1));
        const signal =
          Math.sin(this.simTime * params.frequency * Math.PI * 2 + emitter.phaseOffset) *
          params.amplitude *
          1.4;

        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const idx = (ey + dy) * cols + (ex + dx);
            if (idx >= 0 && idx < this.uCurr.length && !this.walls[idx]) {
              const weight = dx === 0 && dy === 0 ? 1 : 0.45;
              this.uCurr[idx] = signal * weight;
            }
          }
        }
      }

      // 2D Wave Equation: uNext = (2*uCurr - uPrev + c^2 * laplacian) * damping * sponge
      for (let y = 1; y < rows - 1; y++) {
        const rowOffset = y * cols;
        for (let x = 1; x < cols - 1; x++) {
          const idx = rowOffset + x;
          if (this.walls[idx]) {
            this.uNext[idx] = 0;
            continue;
          }
          const laplacian =
            this.uCurr[idx - 1] +
            this.uCurr[idx + 1] +
            this.uCurr[idx - cols] +
            this.uCurr[idx + cols] -
            4 * this.uCurr[idx];

          const nextVal = (2 * this.uCurr[idx] - this.uPrev[idx] + c2 * laplacian) * damp * this.sponge[idx];
          this.uNext[idx] = clamp(nextVal, -4, 4);
        }
      }

      // Rotate buffers without allocating
      const temp = this.uPrev;
      this.uPrev = this.uCurr;
      this.uCurr = this.uNext;
      this.uNext = temp;
    }

    // Sample virtual probe
    const px = Math.floor(this.probeX * (cols - 1));
    const py = Math.floor(this.probeY * (rows - 1));
    const sample = this.uCurr[py * cols + px] ?? 0;
    this.lastProbeValue = sample;
    this.waveform[this.waveCursor] = sample;
    this.waveCursor = (this.waveCursor + 1) % this.waveform.length;
  }

  getMetrics(params: WavesParams): WavesMetrics {
    let sumSq = 0;
    const orderedWaveform: number[] = new Array(this.waveform.length);
    for (let i = 0; i < this.waveform.length; i++) {
      const val = this.waveform[(this.waveCursor + i) % this.waveform.length];
      orderedWaveform[i] = val;
      sumSq += val * val;
    }
    const probeRms = Math.sqrt(sumSq / this.waveform.length);

    let energy = 0;
    for (let i = 0; i < this.uCurr.length; i += 4) {
      const v = this.uCurr[i];
      energy += v * v;
    }

    const wavelengthPx = (params.waveSpeed * 60) / Math.max(0.5, params.frequency);

    return {
      probeAmplitude: this.lastProbeValue,
      probeRms,
      wavelengthPx,
      fieldEnergy: Math.sqrt(energy / (this.uCurr.length / 4)) * 100,
      waveform: orderedWaveform,
      probeX: this.probeX,
      probeY: this.probeY,
    };
  }

  render(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    if (!this.offscreen) {
      this.offscreen = document.createElement('canvas');
      this.offscreen.width = this.cols;
      this.offscreen.height = this.rows;
      this.offCtx = this.offscreen.getContext('2d');
      if (this.offCtx) {
        this.imageData = this.offCtx.createImageData(this.cols, this.rows);
      }
    }
    if (!this.offscreen || !this.offCtx || !this.imageData) return;

    const data = this.imageData.data;
    const len = this.cols * this.rows;

    for (let i = 0; i < len; i++) {
      const p = i * 4;
      if (this.walls[i]) {
        data[p] = 72;
        data[p + 1] = 85;
        data[p + 2] = 104;
        data[p + 3] = 255;
        continue;
      }

      const v = clamp(this.uCurr[i] * 1.15, -1, 1);
      if (v >= 0) {
        // Zero slate -> electric ice cyan -> luminous white crest
        const t = Math.pow(v, 0.78);
        data[p] = Math.round(9 + t * 188);
        data[p + 1] = Math.round(14 + t * 218);
        data[p + 2] = Math.round(23 + t * 232);
      } else {
        // Zero slate -> deep ocean indigo/teal trough
        const t = Math.pow(-v, 0.82);
        data[p] = Math.round(9 + t * 10);
        data[p + 1] = Math.round(14 + t * 44);
        data[p + 2] = Math.round(23 + t * 92);
      }
      data[p + 3] = 255;
    }

    this.offCtx.putImageData(this.imageData, 0, 0);

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.offscreen, 0, 0, width, height);

    // Draw emitters
    for (const emitter of this.emitters) {
      const x = emitter.x * width;
      const y = emitter.y * height;

      ctx.beginPath();
      ctx.arc(x, y, 10, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.18)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(x, y, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = '#E0F2FE';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#38BDF8';
      ctx.stroke();
    }

    // Draw acoustic probe reticle
    const px = this.probeX * width;
    const py = this.probeY * height;
    const pulseRadius = 11 + Math.abs(this.lastProbeValue) * 9;

    ctx.beginPath();
    ctx.arc(px, py, pulseRadius, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(px - 8, py);
    ctx.lineTo(px + 8, py);
    ctx.moveTo(px, py - 8);
    ctx.lineTo(px, py + 8);
    ctx.strokeStyle = '#FBBF24';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.font = '500 11px "JetBrains Mono", monospace';
    ctx.fillStyle = '#FDE68A';
    ctx.fillText('SONDA', px + 14, py - 8);

    ctx.restore();
  }
}
