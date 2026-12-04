import { clamp } from '../../core/math';
import {
  POLLUTANT_SPECS,
  type PollutantType,
  type TideHistoryPoint,
  type TideSceneId,
  type TidesMetrics,
  type TidesParams,
} from './types';

export const TIDAL_PERIOD_HOURS = 12.42; // M2 semi-diurnal Atlantic lunar tide
const CELL_METERS = 80; // 80 m per cell -> 16 km x 10.08 km domain
const CELL_AREA_KM2 = (CELL_METERS * CELL_METERS) / 1_000_000;

export function computeTideHeightM(hours: number, tidalRangeM: number): number {
  const amplitude = tidalRangeM * 0.5;
  return -amplitude * Math.cos((2 * Math.PI * hours) / TIDAL_PERIOD_HOURS);
}

export function computeTideDerivativeMPerH(hours: number, tidalRangeM: number): number {
  const amplitude = tidalRangeM * 0.5;
  return amplitude * ((2 * Math.PI) / TIDAL_PERIOD_HOURS) * Math.sin((2 * Math.PI * hours) / TIDAL_PERIOD_HOURS);
}

export function getTidePhaseLabel(hours: number): string {
  const phase = ((hours % TIDAL_PERIOD_HOURS) + TIDAL_PERIOD_HOURS) % TIDAL_PERIOD_HOURS;
  const frac = phase / TIDAL_PERIOD_HOURS;
  if (frac < 0.08 || frac > 0.92) return 'Bajamar';
  if (frac < 0.42) return 'Subiendo (flujo)';
  if (frac < 0.58) return 'Pleamar';
  return 'Bajando (reflujo)';
}

export class TidesEngine {
  readonly cols: number;
  readonly rows: number;

  // Bed elevation in meters relative to Mean Sea Level (0 m):
  // < -2.2m subtidal sea, [-2.2..+2.2m] intertidal beaches/flats, > +2.2m permanent land
  private bed: Float32Array;
  private baseUx: Float32Array;
  private baseUy: Float32Array;
  private curUx: Float32Array;
  private curUy: Float32Array;

  private conc: Float32Array;
  private concNext: Float32Array;
  private stranded: Float32Array;
  private booms: Uint8Array;

  private offscreen: HTMLCanvasElement | null = null;
  private offCtx: CanvasRenderingContext2D | null = null;
  private imageData: ImageData | null = null;

  hoursElapsed = 0;
  totalInjectedMass = 0;
  leakPoint: { nx: number; ny: number } | null = null;

  private history: TideHistoryPoint[] = [];
  private lastHistoryHour = -1;
  private maxCurrentMs = 0;

  constructor(cols = 200, rows = 126) {
    this.cols = cols;
    this.rows = rows;
    const size = cols * rows;
    this.bed = new Float32Array(size);
    this.baseUx = new Float32Array(size);
    this.baseUy = new Float32Array(size);
    this.curUx = new Float32Array(size);
    this.curUy = new Float32Array(size);
    this.conc = new Float32Array(size);
    this.concNext = new Float32Array(size);
    this.stranded = new Float32Array(size);
    this.booms = new Uint8Array(size);

    this.loadScene('ria');
  }

  clearPollutant(): void {
    this.conc.fill(0);
    this.concNext.fill(0);
    this.stranded.fill(0);
    this.totalInjectedMass = 0;
    this.leakPoint = null;
    this.history = [];
    this.lastHistoryHour = -1;
  }

  clearBooms(): void {
    this.booms.fill(0);
  }

  loadScene(scene: TideSceneId): void {
    this.hoursElapsed = 0.8; // Start on rising flood tide for immediate visual feedback
    this.clearPollutant();
    this.clearBooms();
    this.buildBathymetry(scene);
    this.solveFlowPotential(scene);

    // Seed an initial illustrative spill so the user immediately sees dispersion in action
    if (scene === 'harbor') {
      this.setLeak(0.64, 0.56);
      this.injectSpill(0.64, 0.56, 2.2, 4.5);
    } else if (scene === 'bay') {
      this.injectSpill(0.36, 0.52, 2.6, 5.5);
    } else if (scene === 'storm') {
      this.injectSpill(0.26, 0.56, 2.8, 6.0);
    } else {
      // Classic Atlantic ria spill near the outer mouth / barrier islands
      this.injectSpill(0.36, 0.54, 2.6, 5.5);
    }
  }

  private buildBathymetry(scene: TideSceneId): void {
    const { cols, rows } = this;

    for (let y = 0; y < rows; y++) {
      const ny = y / (rows - 1);
      for (let x = 0; x < cols; x++) {
        const nx = x / (cols - 1);
        const idx = y * cols + x;

        // Subtle deterministic coastal roughness
        const n1 = Math.sin(nx * 19 + ny * 11) * Math.cos(ny * 17 - nx * 9);
        const n2 = Math.sin(nx * 41 - ny * 29) * 0.45;
        const rough = (n1 + n2) * 0.55;

        let elev = -18;

        if (scene === 'harbor') {
          // Coastline on east (x > 0.62) with carved rectangular-organic port basin
          const coastX = 0.6 + Math.sin(ny * 6.5) * 0.04;
          const distLand = nx - coastX;
          elev = distLand * 38 - 3.2 + rough;

          // Dredged harbor basin carved into the coast
          const inBasin = nx > 0.53 && nx < 0.84 && ny > 0.3 && ny < 0.72;
          if (inBasin) {
            const edge = Math.min(nx - 0.53, 0.84 - nx, ny - 0.3, 0.72 - ny);
            elev = Math.min(elev, -7.5 + Math.max(0, 0.06 - edge) * 95);
          }

          // Sandy beach north of harbor
          if (ny < 0.28 && nx > 0.54 && nx < 0.66) {
            elev = (nx - 0.59) * 26 + rough * 0.4;
          }

          // Two granite breakwaters shielding the harbor mouth
          const northJetty = nx > 0.48 && nx < 0.525 && ny > 0.24 && ny < 0.47;
          const southJetty = nx > 0.44 && nx < 0.485 && ny > 0.52 && ny < 0.78;
          if (northJetty || southJetty) {
            elev = 6.5;
          }
        } else if (scene === 'bay') {
          // Wide Atlantic crescent bay with shallow intertidal flats + eastern tidal lagoon
          const crescentX = 0.58 + Math.pow((ny - 0.5) * 1.9, 2) * 0.14 + Math.sin(ny * 10) * 0.025;
          const dist = nx - crescentX;
          // Gentle beach slope so large intertidal strip wets and dries visibly!
          elev = dist * 24 - 1.6 + rough * 0.55;

          // Tidal inlet + inner marsh lagoon on east side
          const inChannel = nx > 0.55 && nx < 0.8 && Math.abs(ny - 0.5) < 0.055;
          const inLagoon = Math.hypot((nx - 0.84) * 1.15, (ny - 0.5) * 0.85) < 0.14;
          if (inChannel) {
            elev = Math.min(elev, -3.5 + Math.abs(ny - 0.5) * 45);
          }
          if (inLagoon) {
            elev = Math.min(elev, -1.6 + Math.hypot(nx - 0.84, ny - 0.5) * 20);
          }
        } else {
          // 'ria' and 'storm': Iconic Galician Atlantic Ría (deep funnel estuary + Cíes-like barrier islands)
          const centerY = 0.52 - Math.sin(nx * Math.PI * 1.15) * 0.09 + (nx - 0.5) * 0.06;
          // Half-width narrows from open ocean (x < 0.25) into estuary head (x -> 0.92)
          const openShelf = clamp((0.26 - nx) * 3.5, 0, 1);
          const riaHalfWidth = clamp(0.32 - nx * 0.24, 0.065, 0.34) + openShelf * 0.5;
          const dy = Math.abs(ny - centerY);

          // Add two realistic coastal coves / beaches along the north & south margins
          const coveNorth = Math.exp(-Math.pow((nx - 0.52) / 0.09, 2)) * (ny < centerY ? 0.055 : 0);
          const coveSouth = Math.exp(-Math.pow((nx - 0.66) / 0.08, 2)) * (ny > centerY ? 0.055 : 0);
          const effectiveWidth = riaHalfWidth + coveNorth + coveSouth;

          const bankDist = dy - effectiveWidth;
          // Gentle intertidal slope near shoreline, deep channel in center
          if (bankDist < 0) {
            const depthRatio = clamp(-bankDist / Math.max(0.06, effectiveWidth), 0, 1);
            const longitudinalDepth = (1 - nx * 0.72) * 24 + 4;
            elev = -Math.pow(depthRatio, 0.8) * longitudinalDepth + rough * 0.45;
          } else {
            elev = Math.pow(bankDist * 4.5, 1.15) * 12 + rough * 0.6;
          }

          // Inner shallow intertidal mudflats & river delta at the head of the ria (x > 0.82)
          if (nx > 0.8) {
            elev += (nx - 0.8) * 34;
          }

          // Two Atlantic barrier islands near the mouth of the ria (like Islas Cíes)
          const isl1 = Math.hypot((nx - 0.26) * 2.5, (ny - 0.37) * 1.15);
          const isl2 = Math.hypot((nx - 0.28) * 2.6, (ny - 0.62) * 1.25);
          if (isl1 < 0.095) {
            elev = Math.max(elev, (0.095 - isl1) * 140 - 1.4);
          }
          if (isl2 < 0.08) {
            elev = Math.max(elev, (0.08 - isl2) * 135 - 1.4);
          }
        }

        this.bed[idx] = clamp(elev, -38, 35);
      }
    }
  }

  /**
   * Solves Laplace's equation (nabla^2 phi = 0) on the wet ocean/estuary domain
   * so tidal currents wrap naturally around islands, headlands, and breakwaters
   * and accelerate through narrow channels (continuity / Venturi effect).
   */
  private solveFlowPotential(scene: TideSceneId): void {
    const { cols, rows } = this;
    const phi = new Float32Array(cols * rows);
    const wetMask = new Uint8Array(cols * rows);

    for (let i = 0; i < this.bed.length; i++) {
      // Any cell wet at spring high tide (+2.3 m) participates in tidal channel flow
      wetMask[i] = this.bed[i] < 2.3 ? 1 : 0;
    }

    // Initial linear guess
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const idx = y * cols + x;
        phi[idx] = scene === 'bay' ? (x / (cols - 1)) * 0.7 + (y / (rows - 1)) * 0.3 : x / (cols - 1);
      }
    }

    // Gauss-Seidel relaxation with Neumann zero-flux on dry coastlines
    for (let iter = 0; iter < 140; iter++) {
      for (let y = 1; y < rows - 1; y++) {
        const ro = y * cols;
        for (let x = 1; x < cols - 1; x++) {
          const idx = ro + x;
          if (!wetMask[idx]) continue;

          let sum = 0;
          let count = 0;
          if (wetMask[idx - 1]) { sum += phi[idx - 1]; count++; }
          if (wetMask[idx + 1]) { sum += phi[idx + 1]; count++; }
          if (wetMask[idx - cols]) { sum += phi[idx - cols]; count++; }
          if (wetMask[idx + cols]) { sum += phi[idx + cols]; count++; }
          if (count > 0) {
            phi[idx] = sum / count;
          }
        }
      }

      // Open Atlantic boundary (west x = 0): phi = 0
      for (let y = 0; y < rows; y++) {
        phi[y * cols] = 0;
      }
      // Inner estuary/lagoon tidal storage boundary: phi = 1
      for (let y = 1; y < rows - 1; y++) {
        for (let x = Math.floor(cols * 0.78); x < cols; x++) {
          const idx = y * cols + x;
          if (wetMask[idx] && (x === cols - 1 || !wetMask[idx + 1])) {
            phi[idx] = 1;
          }
        }
      }
    }

    // Compute gradient v = nabla(phi) normalized so average channel speed is ~1
    let sumMag = 0;
    let wetCount = 0;
    this.baseUx.fill(0);
    this.baseUy.fill(0);

    for (let y = 1; y < rows - 1; y++) {
      const ro = y * cols;
      for (let x = 1; x < cols - 1; x++) {
        const idx = ro + x;
        if (!wetMask[idx]) continue;

        const left = wetMask[idx - 1] ? phi[idx - 1] : phi[idx];
        const right = wetMask[idx + 1] ? phi[idx + 1] : phi[idx];
        const up = wetMask[idx - cols] ? phi[idx - cols] : phi[idx];
        const down = wetMask[idx + cols] ? phi[idx + cols] : phi[idx];

        const gx = (right - left) * 0.5;
        const gy = (down - up) * 0.5;

        // Slight coastal shear + headland eddy curl
        const mag = Math.hypot(gx, gy);
        this.baseUx[idx] = gx;
        this.baseUy[idx] = gy;
        if (mag > 1e-6) {
          sumMag += mag;
          wetCount++;
        }
      }
    }

    const avgMag = wetCount > 0 ? sumMag / wetCount : 1;
    const norm = avgMag > 1e-6 ? 1 / avgMag : 1;
    for (let i = 0; i < this.baseUx.length; i++) {
      this.baseUx[i] = clamp(this.baseUx[i] * norm, -2.8, 2.8);
      this.baseUy[i] = clamp(this.baseUy[i] * norm, -2.8, 2.8);
    }
  }

  injectSpill(nx: number, ny: number, strength = 2.4, radiusCells = 4.8): void {
    const cx = Math.floor(clamp(nx, 0.03, 0.97) * (this.cols - 1));
    const cy = Math.floor(clamp(ny, 0.03, 0.97) * (this.rows - 1));
    const r = Math.ceil(radiusCells);

    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const x = cx + dx;
        const y = cy + dy;
        if (x <= 1 || x >= this.cols - 2 || y <= 1 || y >= this.rows - 2) continue;
        const idx = y * this.cols + x;
        if (this.bed[idx] > 2.2 || this.booms[idx]) continue;
        const d2 = dx * dx + dy * dy;
        if (d2 <= radiusCells * radiusCells) {
          const add = strength * Math.exp(-d2 / (radiusCells * 1.8));
          this.conc[idx] = Math.min(6, this.conc[idx] + add);
          this.totalInjectedMass += add;
        }
      }
    }
  }

  setLeak(nx: number, ny: number): void {
    const x = Math.floor(clamp(nx, 0.04, 0.96) * (this.cols - 1));
    const y = Math.floor(clamp(ny, 0.04, 0.96) * (this.rows - 1));
    if (this.bed[y * this.cols + x] < 1.8) {
      this.leakPoint = { nx: clamp(nx, 0.04, 0.96), ny: clamp(ny, 0.04, 0.96) };
    }
  }

  paintBoom(nx: number, ny: number, erase: boolean): void {
    const cx = Math.floor(clamp(nx, 0.02, 0.98) * (this.cols - 1));
    const cy = Math.floor(clamp(ny, 0.02, 0.98) * (this.rows - 1));
    const r = erase ? 3 : 1;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const x = cx + dx;
        const y = cy + dy;
        if (x <= 1 || x >= this.cols - 2 || y <= 1 || y >= this.rows - 2) continue;
        const idx = y * this.cols + x;
        if (this.bed[idx] > 2.2) continue;
        this.booms[idx] = erase ? 0 : 1;
      }
    }
  }

  /**
   * Advances simulation by `dtHours` using:
   * 1. M2 semi-diurnal tidal elevation + dynamic intertidal wetting/drying
   * 2. Potential-flow tidal currents + river outflow + 3% wind drift
   * 3. Semi-Lagrangian Advection + Turbulent Diffusion + First-order Decay + Beaching
   */
  step(params: TidesParams, dtHours = 0.045): void {
    const { cols, rows } = this;
    const spec = POLLUTANT_SPECS[params.pollutant];

    this.hoursElapsed += dtHours;
    const dtSeconds = dtHours * 3600;
    const tideH = computeTideHeightM(this.hoursElapsed, params.tidalRange);
    const tideRate = computeTideDerivativeMPerH(this.hoursElapsed, params.tidalRange);

    // Continuous leak source if placed
    if (this.leakPoint) {
      this.injectSpill(this.leakPoint.nx, this.leakPoint.ny, 1.35 * dtHours * 10, 2.6);
    }

    // Wind drift vector (NOAA ~3% rule: wind km/h -> m/s * windFactor)
    const windMs = params.windSpeed / 3.6;
    const windRad = (params.windAngleDeg * Math.PI) / 180;
    const windDriftX = Math.cos(windRad) * windMs * spec.windFactor;
    const windDriftY = Math.sin(windRad) * windMs * spec.windFactor;

    // Peak Atlantic tidal current ~0.75..1.35 m/s proportional to d(eta)/dt
    const tidalVelocityScale = tideRate * 0.92;
    const riverScale = params.riverFlow * 0.42;

    let maxCur = 0;

    // 1. Update velocity field (m/s) on currently wet cells
    for (let y = 1; y < rows - 1; y++) {
      const ro = y * cols;
      for (let x = 1; x < cols - 1; x++) {
        const idx = ro + x;
        const depth = tideH - this.bed[idx];
        if (depth <= 0.05 || this.booms[idx]) {
          this.curUx[idx] = 0;
          this.curUy[idx] = 0;
          continue;
        }

        // Shallow bottom friction dampens currents right on the beach
        const depthDrag = clamp(depth / 2.2, 0.18, 1);

        // Longshore Atlantic residual drift on open shelf (southward Portugal/Galicia current)
        const shelfMask = clamp((0.35 - x / cols) * 3, 0, 1);
        const longshoreY = shelfMask * 0.14;

        // Tidal + river + wind + slight Coriolis/eddy swirl near headlands
        let u = (this.baseUx[idx] * (tidalVelocityScale - riverScale) + windDriftX) * depthDrag;
        let v = (this.baseUy[idx] * (tidalVelocityScale - riverScale) + windDriftY + longshoreY) * depthDrag;

        // Zero normal component into solid barriers/booms
        if ((u > 0 && (tideH - this.bed[idx + 1] <= 0.05 || this.booms[idx + 1])) ||
            (u < 0 && (tideH - this.bed[idx - 1] <= 0.05 || this.booms[idx - 1]))) {
          u = 0;
        }
        if ((v > 0 && (tideH - this.bed[idx + cols] <= 0.05 || this.booms[idx + cols])) ||
            (v < 0 && (tideH - this.bed[idx - cols] <= 0.05 || this.booms[idx - cols]))) {
          v = 0;
        }

        this.curUx[idx] = u;
        this.curUy[idx] = v;
        const spd = Math.hypot(u, v);
        if (spd > maxCur) maxCur = spd;
      }
    }
    this.maxCurrentMs = maxCur;

    // 2. Semi-Lagrangian Advection (unconditionally stable)
    const cellsPerMs = dtSeconds / CELL_METERS;
    for (let y = 1; y < rows - 1; y++) {
      const ro = y * cols;
      for (let x = 1; x < cols - 1; x++) {
        const idx = ro + x;
        const depth = tideH - this.bed[idx];
        if (depth <= 0.05 || this.booms[idx]) {
          // Exposed intertidal cell at low tide: waterborne pollutant strands on sand!
          if (this.conc[idx] > 0 && !this.booms[idx]) {
            this.stranded[idx] = Math.min(6, this.stranded[idx] + this.conc[idx]);
          }
          this.concNext[idx] = 0;
          continue;
        }

        const backX = x - this.curUx[idx] * cellsPerMs;
        const backY = y - this.curUy[idx] * cellsPerMs;

        // Open Atlantic western boundary flushes out cleanly (zero inflow)
        if (backX < 1) {
          this.concNext[idx] = 0;
          continue;
        }

        const bx = clamp(backX, 1, cols - 2.001);
        const by = clamp(backY, 1, rows - 2.001);
        const x0 = Math.floor(bx);
        const y0 = Math.floor(by);
        const fx = bx - x0;
        const fy = by - y0;

        const i00 = y0 * cols + x0;
        const i10 = i00 + 1;
        const i01 = i00 + cols;
        const i11 = i01 + 1;

        const w00 = tideH - this.bed[i00] > 0.05 && !this.booms[i00] ? (1 - fx) * (1 - fy) : 0;
        const w10 = tideH - this.bed[i10] > 0.05 && !this.booms[i10] ? fx * (1 - fy) : 0;
        const w01 = tideH - this.bed[i01] > 0.05 && !this.booms[i01] ? (1 - fx) * fy : 0;
        const w11 = tideH - this.bed[i11] > 0.05 && !this.booms[i11] ? fx * fy : 0;

        const wSum = w00 + w10 + w01 + w11;
        if (wSum > 0.001) {
          this.concNext[idx] =
            (this.conc[i00] * w00 +
              this.conc[i10] * w10 +
              this.conc[i01] * w01 +
              this.conc[i11] * w11) /
            wSum;
        } else {
          this.concNext[idx] = this.conc[idx];
        }
      }
    }

    // 3. Flux-conserving Turbulent Diffusion + Decay + Intertidal Stranding/Re-floating
    const diffCoeff = params.diffusivity * spec.diffScale;
    const alpha = clamp((diffCoeff * dtSeconds) / (CELL_METERS * CELL_METERS), 0, 0.22);
    const decayFactor = Math.exp((-Math.LN2 / spec.halfLifeHours) * dtHours);

    for (let y = 1; y < rows - 1; y++) {
      const ro = y * cols;
      for (let x = 1; x < cols - 1; x++) {
        const idx = ro + x;
        const depth = tideH - this.bed[idx];
        if (depth <= 0.05 || this.booms[idx]) {
          this.conc[idx] = 0;
          // Stranded pollutant slowly weathers/degrades at 30% of water rate
          if (this.stranded[idx] > 0) {
            this.stranded[idx] *= Math.exp((-Math.LN2 / (spec.halfLifeHours * 3)) * dtHours);
            if (this.stranded[idx] < 0.0005) this.stranded[idx] = 0;
          }
          continue;
        }

        const c0 = this.concNext[idx];
        let lap = 0;
        let dryNeighbor = false;

        const neighbors = [idx - 1, idx + 1, idx - cols, idx + cols];
        for (let k = 0; k < 4; k++) {
          const ni = neighbors[k];
          if (tideH - this.bed[ni] > 0.05 && !this.booms[ni]) {
            lap += this.concNext[ni] - c0;
          } else if (!this.booms[ni]) {
            dryNeighbor = true;
          }
        }

        let c = Math.max(0, (c0 + alpha * lap) * decayFactor);

        // Intertidal beaching on shallow foreshore or shoreline contact
        if ((depth < 0.85 || dryNeighbor) && c > 0.002) {
          const strandFrac = clamp(spec.stickiness * dtHours * 1.4, 0, 0.35);
          const delta = c * strandFrac;
          this.stranded[idx] = Math.min(6, this.stranded[idx] + delta);
          c -= delta;
        } else if (depth > 0.95 && this.stranded[idx] > 0.002) {
          // Flood tide partially re-floats previously stranded slick
          const refloat = this.stranded[idx] * clamp(spec.refloatRate * dtHours * 2.5, 0, 0.25);
          this.stranded[idx] -= refloat;
          c += refloat;
        }

        this.conc[idx] = c < 0.0004 ? 0 : c;
      }
    }

    // Record hourly telemetry history
    if (this.hoursElapsed - this.lastHistoryHour >= 0.45) {
      this.lastHistoryHour = this.hoursElapsed;
      const m = this.computeCurrentTotals(params);
      this.history.push({
        hours: this.hoursElapsed,
        tideHeightM: tideH,
        inWaterPct: m.inWaterPct,
        strandedPct: m.strandedPct,
        decayedPct: m.lostOrDecayedPct,
        affectedKm2: m.affectedAreaKm2,
      });
      if (this.history.length > 120) {
        this.history.shift();
      }
    }
  }

  private computeCurrentTotals(params: TidesParams) {
    let inWaterMass = 0;
    let strandedMass = 0;
    let affectedCells = 0;
    let peak = 0;

    for (let i = 0; i < this.conc.length; i++) {
      const c = this.conc[i];
      const s = this.stranded[i];
      inWaterMass += c;
      strandedMass += s;
      if (c > 0.04 || s > 0.04) affectedCells++;
      if (c > peak) peak = c;
    }

    const denom = Math.max(this.totalInjectedMass, inWaterMass + strandedMass, 0.0001);
    const inWaterPct = clamp((inWaterMass / denom) * 100, 0, 100);
    const strandedPct = clamp((strandedMass / denom) * 100, 0, 100);
    const lostOrDecayedPct = clamp(100 - inWaterPct - strandedPct, 0, 100);

    return {
      tideHeightM: computeTideHeightM(this.hoursElapsed, params.tidalRange),
      affectedAreaKm2: affectedCells * CELL_AREA_KM2,
      inWaterMass,
      strandedMass,
      inWaterPct,
      strandedPct,
      lostOrDecayedPct,
      peakConcentration: peak,
    };
  }

  getMetrics(params: TidesParams): TidesMetrics {
    const totals = this.computeCurrentTotals(params);
    return {
      hoursElapsed: this.hoursElapsed,
      tideHeightM: totals.tideHeightM,
      tidePhaseLabel: getTidePhaseLabel(this.hoursElapsed),
      maxCurrentMs: this.maxCurrentMs,
      affectedAreaKm2: totals.affectedAreaKm2,
      inWaterMass: totals.inWaterMass,
      strandedMass: totals.strandedMass,
      inWaterPct: totals.inWaterPct,
      strandedPct: totals.strandedPct,
      lostOrDecayedPct: totals.lostOrDecayedPct,
      peakConcentration: totals.peakConcentration,
      history: this.history.slice(),
    };
  }

  private getPollutantRGB(pollutant: PollutantType, intensity: number): [number, number, number] {
    if (pollutant === 'chemical') {
      // Luminous cyan-emerald chemical plume
      return [
        Math.round(35 + intensity * 65),
        Math.round(215 + intensity * 35),
        Math.round(165 + intensity * 55),
      ];
    }
    if (pollutant === 'pellets') {
      // Crisp pale gold / ivory microplastic slick
      return [
        Math.round(235 + intensity * 20),
        Math.round(215 + intensity * 30),
        Math.round(135 + intensity * 70),
      ];
    }
    // Oil/Fuel: rich warm amber -> glowing coral-orange core
    return [
      Math.round(210 + intensity * 45),
      Math.round(92 + intensity * 95),
      Math.round(28 + intensity * 35),
    ];
  }

  render(ctx: CanvasRenderingContext2D, width: number, height: number, params: TidesParams): void {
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

    const tideH = computeTideHeightM(this.hoursElapsed, params.tidalRange);
    const data = this.imageData.data;
    const len = this.cols * this.rows;

    for (let i = 0; i < len; i++) {
      const p = i * 4;
      const bedElev = this.bed[i];
      const depth = tideH - bedElev;

      let r = 0;
      let g = 0;
      let b = 0;

      if (depth > 0.05) {
        // Underwater bathymetry: deep Atlantic blue -> shallow turquoise near shore
        const dNorm = clamp(depth / 22, 0, 1);
        r = Math.round(19 - dNorm * 13);
        g = Math.round(78 - dNorm * 56);
        b = Math.round(112 - dNorm * 68);

        // Subtle animated shoreline surf foam
        if (depth < 0.45) {
          const foam = (0.45 - depth) / 0.45;
          r = Math.round(r + foam * 85);
          g = Math.round(g + foam * 95);
          b = Math.round(b + foam * 90);
        }

        // Bathymetric contour hints every 5 m
        if (Math.abs((bedElev % 5 + 5) % 5) < 0.16 && depth > 1.5) {
          r += 8;
          g += 12;
          b += 14;
        }
      } else if (bedElev < 2.25) {
        // Exposed intertidal sand / tidal flat! Clearly distinct from permanent green land
        const wetGrad = clamp((bedElev - tideH) / 3.2, 0, 1);
        r = Math.round(76 + wetGrad * 42);
        g = Math.round(72 + wetGrad * 34);
        b = Math.round(58 + wetGrad * 20);
      } else {
        // Permanent Atlantic coastal land / granite hills
        const hill = clamp((bedElev - 2.25) / 22, 0, 1);
        r = Math.round(28 + hill * 30);
        g = Math.round(42 + hill * 34);
        b = Math.round(35 + hill * 22);
      }

      // Overlay waterborne pollutant plume
      const c = this.conc[i];
      if (c > 0.015) {
        const intensity = clamp(Math.log1p(c * 2.2) / 1.9, 0, 1);
        const [pr, pg, pb] = this.getPollutantRGB(params.pollutant, intensity);
        const alpha = clamp(intensity * 0.92, 0.08, 0.94);
        r = Math.round(r * (1 - alpha) + pr * alpha);
        g = Math.round(g * (1 - alpha) + pg * alpha);
        b = Math.round(b * (1 - alpha) + pb * alpha);
      }

      // Overlay stranded coastal pollutant (dark rust-red stain along affected beaches!)
      const s = this.stranded[i];
      if (s > 0.02) {
        const sInt = clamp(Math.log1p(s * 2.6) / 1.7, 0, 1);
        const alpha = clamp(sInt * 0.88, 0.16, 0.9);
        const sr = params.pollutant === 'chemical' ? 52 : 220;
        const sg = params.pollutant === 'chemical' ? 211 : 68;
        const sb = params.pollutant === 'chemical' ? 153 : 56;
        r = Math.round(r * (1 - alpha) + sr * alpha);
        g = Math.round(g * (1 - alpha) + sg * alpha);
        b = Math.round(b * (1 - alpha) + sb * alpha);
      }

      // Floating containment boom
      if (this.booms[i]) {
        r = 251;
        g = 191;
        b = 36;
      }

      data[p] = r;
      data[p + 1] = g;
      data[p + 2] = b;
      data[p + 3] = 255;
    }

    this.offCtx.putImageData(this.imageData, 0, 0);

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.offscreen, 0, 0, width, height);

    // Optional tidal current velocity vector arrows
    if (params.showVectors) {
      const stepX = 11;
      const stepY = 9;
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.38)';
      ctx.fillStyle = 'rgba(226, 232, 240, 0.42)';
      ctx.lineWidth = 1.1;

      for (let gy = 5; gy < this.rows - 4; gy += stepY) {
        for (let gx = 6; gx < this.cols - 4; gx += stepX) {
          const idx = gy * this.cols + gx;
          const u = this.curUx[idx];
          const v = this.curUy[idx];
          const spd = Math.hypot(u, v);
          if (spd < 0.06) continue;

          const px = (gx / this.cols) * width;
          const py = (gy / this.rows) * height;
          const lenPx = clamp(spd * 18, 4, 22);
          const ang = Math.atan2(v, u);
          const ex = px + Math.cos(ang) * lenPx;
          const ey = py + Math.sin(ang) * lenPx;

          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(ex, ey);
          ctx.stroke();

          // Tiny arrowhead
          ctx.beginPath();
          ctx.moveTo(ex, ey);
          ctx.lineTo(ex - Math.cos(ang - 0.5) * 4.2, ey - Math.sin(ang - 0.5) * 4.2);
          ctx.lineTo(ex - Math.cos(ang + 0.5) * 4.2, ey - Math.sin(ang + 0.5) * 4.2);
          ctx.closePath();
          ctx.fill();
        }
      }
    }

    // Active continuous leak marker
    if (this.leakPoint) {
      const lx = this.leakPoint.nx * width;
      const ly = this.leakPoint.ny * height;
      const pulse = 8 + Math.sin(this.hoursElapsed * 14) * 3;
      ctx.beginPath();
      ctx.arc(lx, ly, pulse, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(248, 113, 113, 0.85)';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(lx, ly, 3.8, 0, Math.PI * 2);
      ctx.fillStyle = '#FCA5A5';
      ctx.fill();

      ctx.font = '600 10.5px "JetBrains Mono", monospace';
      ctx.fillStyle = '#FECACA';
      ctx.fillText('FUGA ACTIVA', lx + 12, ly + 3);
    }

    // Top-left live oceanographic clock badge
    const phase = getTidePhaseLabel(this.hoursElapsed);
    const sign = tideH >= 0 ? '+' : '';
    const clockText = `t = ${this.hoursElapsed.toFixed(1)} h  ·  Marea ${sign}${tideH.toFixed(2)} m (${phase})`;
    ctx.font = '500 12px "JetBrains Mono", monospace';
    const textW = ctx.measureText(clockText).width;
    ctx.fillStyle = 'rgba(8, 11, 16, 0.78)';
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(14, 14, textW + 24, 30, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#E2E8F0';
    ctx.fillText(clockText, 26, 33);

    // Bottom-right scale bar (2 km = 25 cells)
    const scalePx = (25 / this.cols) * width;
    const sx = width - scalePx - 18;
    const sy = height - 22;
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.7)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(sx, sy - 4);
    ctx.lineTo(sx, sy);
    ctx.lineTo(sx + scalePx, sy);
    ctx.lineTo(sx + scalePx, sy - 4);
    ctx.stroke();
    ctx.font = '500 11px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(226, 232, 240, 0.8)';
    ctx.fillText('2 km · Atlántico (O → E)', sx, sy - 8);

    ctx.restore();
  }
}
