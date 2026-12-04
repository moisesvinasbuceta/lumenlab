import { clamp, createSeededRng } from '../../core/math';

export type EcoTool = 'prey' | 'predator' | 'water' | 'land';
export type EcoSceneId = 'balanced' | 'islands' | 'evolution' | 'collapse';

export type EcosystemParams = {
  scene: EcoSceneId;
  tool: EcoTool;
  plantGrowth: number;
  preyRepro: number;
  predatorMetabolism: number;
  mutationRate: number;
  seed: number;
};

export type EcoHistoryPoint = {
  t: number;
  prey: number;
  predators: number;
  vegetation: number;
  avgPreySpeed: number;
};

export type EcosystemMetrics = {
  tick: number;
  preyCount: number;
  predatorCount: number;
  vegetationPct: number;
  avgPreySpeed: number;
  avgPredatorSpeed: number;
  history: EcoHistoryPoint[];
};

type Agent = {
  id: number;
  species: 'prey' | 'predator';
  x: number;
  y: number;
  vx: number;
  vy: number;
  energy: number;
  speedTrait: number;
  age: number;
};

export const ECOSYSTEM_DEFAULT_PARAMS: EcosystemParams = {
  scene: 'balanced',
  tool: 'prey',
  plantGrowth: 0.42,
  preyRepro: 0.62,
  predatorMetabolism: 0.36,
  mutationRate: 0.14,
  seed: 42,
};

const MAX_PREY = 480;
const MAX_PREDATORS = 220;

export class EcosystemEngine {
  readonly gridCols = 64;
  readonly gridRows = 40;
  readonly worldW = 640;
  readonly worldH = 400;

  private food: Float32Array;
  private water: Uint8Array;
  private agents: Agent[] = [];
  private nextId = 1;
  private rng: () => number;
  private tick = 0;
  private history: EcoHistoryPoint[] = [];

  // Spatial hash buckets
  private readonly hashCols = 16;
  private readonly hashRows = 10;
  private preyBuckets: Agent[][];
  private predBuckets: Agent[][];

  constructor() {
    const cells = this.gridCols * this.gridRows;
    this.food = new Float32Array(cells);
    this.water = new Uint8Array(cells);
    this.rng = createSeededRng(42);

    const bucketCount = this.hashCols * this.hashRows;
    this.preyBuckets = Array.from({ length: bucketCount }, () => []);
    this.predBuckets = Array.from({ length: bucketCount }, () => []);

    this.loadScene('balanced', 42);
  }

  loadScene(scene: EcoSceneId, seed = 42): void {
    this.rng = createSeededRng(seed + scene.length * 997);
    this.tick = 0;
    this.agents = [];
    this.history = [];
    this.water.fill(0);

    for (let i = 0; i < this.food.length; i++) {
      this.food[i] = 0.55 + this.rng() * 0.4;
    }

    if (scene === 'islands') {
      const mid = Math.floor(this.gridCols / 2);
      for (let y = 0; y < this.gridRows; y++) {
        const wobble = Math.round(Math.sin(y * 0.25) * 2.2);
        for (let dx = -3; dx <= 3; dx++) {
          const x = clamp(mid + wobble + dx, 0, this.gridCols - 1);
          const idx = y * this.gridCols + x;
          this.water[idx] = 1;
          this.food[idx] = 0;
        }
      }
      // Left island: calmer ecosystem; Right island: higher predator density
      this.spawnGroup('prey', 0.24, 0.5, 65, 0.17, 1.0);
      this.spawnGroup('predator', 0.24, 0.5, 10, 0.14, 1.0);
      this.spawnGroup('prey', 0.76, 0.5, 55, 0.17, 1.15);
      this.spawnGroup('predator', 0.76, 0.5, 22, 0.14, 1.12);
    } else if (scene === 'collapse') {
      this.spawnGroup('prey', 0.5, 0.5, 95, 0.36, 1.0);
      this.spawnGroup('predator', 0.5, 0.5, 52, 0.32, 1.08);
    } else if (scene === 'evolution') {
      for (let i = 0; i < this.food.length; i++) {
        this.food[i] = 0.28 + this.rng() * 0.35;
      }
      this.spawnGroup('prey', 0.5, 0.5, 130, 0.4, 0.85);
      this.spawnGroup('predator', 0.5, 0.5, 26, 0.38, 0.92);
    } else {
      // balanced
      this.spawnGroup('prey', 0.5, 0.5, 125, 0.42, 1.0);
      this.spawnGroup('predator', 0.5, 0.5, 22, 0.38, 1.0);
    }

    this.recordHistory();
  }

  private spawnGroup(
    species: 'prey' | 'predator',
    nx: number,
    ny: number,
    count: number,
    spread: number,
    baseSpeed: number,
  ): void {
    for (let i = 0; i < count; i++) {
      const px = clamp(nx + (this.rng() - 0.5) * spread * 2, 0.04, 0.96) * this.worldW;
      const py = clamp(ny + (this.rng() - 0.5) * spread * 2, 0.04, 0.96) * this.worldH;
      if (this.isWaterAtWorld(px, py)) continue;

      const angle = this.rng() * Math.PI * 2;
      const speedTrait = clamp(baseSpeed + (this.rng() - 0.5) * 0.25, 0.65, 1.65);
      this.agents.push({
        id: this.nextId++,
        species,
        x: px,
        y: py,
        vx: Math.cos(angle),
        vy: Math.sin(angle),
        energy: species === 'prey' ? 0.62 + this.rng() * 0.28 : 0.72 + this.rng() * 0.3,
        speedTrait,
        age: 0,
      });
    }
  }

  private isWaterAtWorld(wx: number, wy: number): boolean {
    const gx = clamp(Math.floor((wx / this.worldW) * this.gridCols), 0, this.gridCols - 1);
    const gy = clamp(Math.floor((wy / this.worldH) * this.gridRows), 0, this.gridRows - 1);
    return this.water[gy * this.gridCols + gx] === 1;
  }

  paintBrush(nx: number, ny: number, tool: EcoTool): void {
    const wx = clamp(nx, 0.02, 0.98) * this.worldW;
    const wy = clamp(ny, 0.02, 0.98) * this.worldH;

    if (tool === 'prey' || tool === 'predator') {
      const currentCount = this.agents.filter((a) => a.species === tool).length;
      const limit = tool === 'prey' ? MAX_PREY : MAX_PREDATORS;
      if (currentCount >= limit) return;
      this.spawnGroup(tool, nx, ny, tool === 'prey' ? 6 : 3, 0.04, 1.0);
      return;
    }

    const gx0 = Math.floor((wx / this.worldW) * this.gridCols);
    const gy0 = Math.floor((wy / this.worldH) * this.gridRows);
    const radius = 2;
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (dx * dx + dy * dy > radius * radius + 0.5) continue;
        const gx = gx0 + dx;
        const gy = gy0 + dy;
        if (gx < 0 || gx >= this.gridCols || gy < 0 || gy >= this.gridRows) continue;
        const idx = gy * this.gridCols + gx;
        if (tool === 'water') {
          this.water[idx] = 1;
          this.food[idx] = 0;
        } else {
          this.water[idx] = 0;
          this.food[idx] = Math.max(this.food[idx], 0.55);
        }
      }
    }
  }

  triggerDrought(): void {
    for (let i = 0; i < this.food.length; i++) {
      if (!this.water[i]) {
        this.food[i] *= 0.22;
      }
    }
  }

  triggerBloom(): void {
    for (let i = 0; i < this.food.length; i++) {
      if (!this.water[i]) {
        this.food[i] = clamp(this.food[i] + 0.55, 0, 1);
      }
    }
  }

  private rebuildBuckets(): void {
    for (let i = 0; i < this.preyBuckets.length; i++) {
      this.preyBuckets[i].length = 0;
      this.predBuckets[i].length = 0;
    }
    for (const a of this.agents) {
      const bx = clamp(Math.floor((a.x / this.worldW) * this.hashCols), 0, this.hashCols - 1);
      const by = clamp(Math.floor((a.y / this.worldH) * this.hashRows), 0, this.hashRows - 1);
      const idx = by * this.hashCols + bx;
      if (a.species === 'prey') {
        this.preyBuckets[idx].push(a);
      } else {
        this.predBuckets[idx].push(a);
      }
    }
  }

  private findNearest(
    x: number,
    y: number,
    buckets: Agent[][],
    maxDist: number,
  ): Agent | null {
    const bx0 = clamp(Math.floor((x / this.worldW) * this.hashCols), 0, this.hashCols - 1);
    const by0 = clamp(Math.floor((y / this.worldH) * this.hashRows), 0, this.hashRows - 1);
    let best: Agent | null = null;
    let bestD2 = maxDist * maxDist;

    for (let dy = -1; dy <= 1; dy++) {
      const by = by0 + dy;
      if (by < 0 || by >= this.hashRows) continue;
      for (let dx = -1; dx <= 1; dx++) {
        const bx = bx0 + dx;
        if (bx < 0 || bx >= this.hashCols) continue;
        const list = buckets[by * this.hashCols + bx];
        for (let i = 0; i < list.length; i++) {
          const cand = list[i];
          if (cand.energy <= 0) continue;
          const ddx = cand.x - x;
          const ddy = cand.y - y;
          const d2 = ddx * ddx + ddy * ddy;
          if (d2 < bestD2) {
            bestD2 = d2;
            best = cand;
          }
        }
      }
    }
    return best;
  }

  step(params: EcosystemParams, steps = 1): void {
    for (let s = 0; s < steps; s++) {
      this.tick++;

      // 1. Regrow vegetation logistically
      const growth = params.plantGrowth * 0.0085;
      for (let i = 0; i < this.food.length; i++) {
        if (this.water[i]) continue;
        const cur = this.food[i];
        this.food[i] = clamp(cur + growth * (0.25 + cur) * (1 - cur), 0, 1);
      }

      // 2. Build spatial hash
      this.rebuildBuckets();

      let preyTotal = 0;
      let predTotal = 0;
      for (const a of this.agents) {
        if (a.species === 'prey') preyTotal++;
        else predTotal++;
      }

      const newborns: Agent[] = [];

      // 3. Update agents
      for (const a of this.agents) {
        if (a.energy <= 0) continue;
        a.age++;

        let steerX = a.vx * 0.72 + (this.rng() - 0.5) * 0.55;
        let steerY = a.vy * 0.72 + (this.rng() - 0.5) * 0.55;

        if (a.species === 'prey') {
          const threat = this.findNearest(a.x, a.y, this.predBuckets, 52);
          if (threat) {
            const dx = a.x - threat.x;
            const dy = a.y - threat.y;
            const dist = Math.hypot(dx, dy) || 1;
            steerX += (dx / dist) * 2.1;
            steerY += (dy / dist) * 2.1;
          } else {
            // Seek greener neighbor cell
            const gx = clamp(Math.floor((a.x / this.worldW) * this.gridCols), 0, this.gridCols - 1);
            const gy = clamp(Math.floor((a.y / this.worldH) * this.gridRows), 0, this.gridRows - 1);
            let bestFood = this.food[gy * this.gridCols + gx];
            let bestDx = 0;
            let bestDy = 0;
            for (let oy = -1; oy <= 1; oy++) {
              for (let ox = -1; ox <= 1; ox++) {
                const nx = gx + ox;
                const ny = gy + oy;
                if (nx < 0 || nx >= this.gridCols || ny < 0 || ny >= this.gridRows) continue;
                const idx = ny * this.gridCols + nx;
                if (!this.water[idx] && this.food[idx] > bestFood + 0.05) {
                  bestFood = this.food[idx];
                  bestDx = ox;
                  bestDy = oy;
                }
              }
            }
            steerX += bestDx * 0.75;
            steerY += bestDy * 0.75;
          }
        } else {
          // Predator chases nearest prey
          const target = this.findNearest(a.x, a.y, this.preyBuckets, 68);
          if (target) {
            const dx = target.x - a.x;
            const dy = target.y - a.y;
            const dist = Math.hypot(dx, dy) || 1;
            steerX += (dx / dist) * 2.3;
            steerY += (dy / dist) * 2.3;

            if (dist < 7.5 && target.energy > 0) {
              target.energy = 0;
              a.energy = clamp(a.energy + 0.48, 0, 1.55);
            }
          }
        }

        const mag = Math.hypot(steerX, steerY) || 1;
        a.vx = steerX / mag;
        a.vy = steerY / mag;

        const baseStep = a.species === 'prey' ? 1.55 : 1.78;
        const speed = baseStep * a.speedTrait;
        let nextX = a.x + a.vx * speed;
        let nextY = a.y + a.vy * speed;

        // Bounce off borders
        if (nextX < 6 || nextX > this.worldW - 6) {
          a.vx = -a.vx;
          nextX = clamp(nextX, 6, this.worldW - 6);
        }
        if (nextY < 6 || nextY > this.worldH - 6) {
          a.vy = -a.vy;
          nextY = clamp(nextY, 6, this.worldH - 6);
        }

        // Bounce off water barriers
        if (this.isWaterAtWorld(nextX, nextY)) {
          a.vx = -a.vx + (this.rng() - 0.5) * 0.6;
          a.vy = -a.vy + (this.rng() - 0.5) * 0.6;
        } else {
          a.x = nextX;
          a.y = nextY;
        }

        // Grazing & metabolism (speed trade-off: speed^1.45)
        const speedCost = Math.pow(a.speedTrait, 1.45);
        if (a.species === 'prey') {
          const gx = clamp(Math.floor((a.x / this.worldW) * this.gridCols), 0, this.gridCols - 1);
          const gy = clamp(Math.floor((a.y / this.worldH) * this.gridRows), 0, this.gridRows - 1);
          const idx = gy * this.gridCols + gx;
          if (!this.water[idx] && this.food[idx] > 0.05) {
            const eaten = Math.min(this.food[idx], 0.042);
            this.food[idx] -= eaten;
            a.energy = clamp(a.energy + eaten * 1.45, 0, 1.35);
          }
          a.energy -= 0.0085 * speedCost;

          const reproThreshold = 1.28 - params.preyRepro * 0.34;
          if (a.energy > reproThreshold && preyTotal + newborns.length < MAX_PREY) {
            a.energy *= 0.52;
            preyTotal++;
            const mutatedSpeed = clamp(
              a.speedTrait + (this.rng() - 0.5) * params.mutationRate * 0.45,
              0.55,
              1.75,
            );
            newborns.push({
              id: this.nextId++,
              species: 'prey',
              x: clamp(a.x + (this.rng() - 0.5) * 6, 6, this.worldW - 6),
              y: clamp(a.y + (this.rng() - 0.5) * 6, 6, this.worldH - 6),
              vx: -a.vx,
              vy: -a.vy,
              energy: a.energy,
              speedTrait: mutatedSpeed,
              age: 0,
            });
          }
        } else {
          a.energy -= (0.0045 + params.predatorMetabolism * 0.014) * speedCost;
          if (a.energy > 1.24 && predTotal < MAX_PREDATORS) {
            a.energy *= 0.52;
            predTotal++;
            const mutatedSpeed = clamp(
              a.speedTrait + (this.rng() - 0.5) * params.mutationRate * 0.45,
              0.55,
              1.75,
            );
            newborns.push({
              id: this.nextId++,
              species: 'predator',
              x: clamp(a.x + (this.rng() - 0.5) * 6, 6, this.worldW - 6),
              y: clamp(a.y + (this.rng() - 0.5) * 6, 6, this.worldH - 6),
              vx: -a.vx,
              vy: -a.vy,
              energy: a.energy,
              speedTrait: mutatedSpeed,
              age: 0,
            });
          }
        }
      }

      // Filter dead agents and append offspring
      const alive: Agent[] = [];
      for (let i = 0; i < this.agents.length; i++) {
        if (this.agents[i].energy > 0) alive.push(this.agents[i]);
      }
      for (let i = 0; i < newborns.length; i++) {
        if (!this.isWaterAtWorld(newborns[i].x, newborns[i].y)) {
          alive.push(newborns[i]);
        }
      }
      this.agents = alive;

      if (this.tick % 8 === 0) {
        this.recordHistory();
      }
    }
  }

  private recordHistory(): void {
    const metrics = this.computeSnapshot();
    this.history.push({
      t: this.tick,
      prey: metrics.preyCount,
      predators: metrics.predatorCount,
      vegetation: metrics.vegetationPct,
      avgPreySpeed: metrics.avgPreySpeed,
    });
    if (this.history.length > 140) {
      this.history.shift();
    }
  }

  private computeSnapshot(): Omit<EcosystemMetrics, 'history'> {
    let preyCount = 0;
    let predCount = 0;
    let preySpeedSum = 0;
    let predSpeedSum = 0;

    for (const a of this.agents) {
      if (a.species === 'prey') {
        preyCount++;
        preySpeedSum += a.speedTrait;
      } else {
        predCount++;
        predSpeedSum += a.speedTrait;
      }
    }

    let landCells = 0;
    let foodSum = 0;
    for (let i = 0; i < this.food.length; i++) {
      if (!this.water[i]) {
        landCells++;
        foodSum += this.food[i];
      }
    }

    return {
      tick: this.tick,
      preyCount,
      predatorCount: predCount,
      vegetationPct: landCells > 0 ? (foodSum / landCells) * 100 : 0,
      avgPreySpeed: preyCount > 0 ? preySpeedSum / preyCount : 0,
      avgPredatorSpeed: predCount > 0 ? predSpeedSum / predCount : 0,
    };
  }

  getMetrics(): EcosystemMetrics {
    const snap = this.computeSnapshot();
    return {
      ...snap,
      history: this.history.slice(),
    };
  }

  render(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    const cellW = width / this.gridCols;
    const cellH = height / this.gridRows;

    // Terrain cells
    for (let gy = 0; gy < this.gridRows; gy++) {
      const rowOff = gy * this.gridCols;
      for (let gx = 0; gx < this.gridCols; gx++) {
        const idx = rowOff + gx;
        if (this.water[idx]) {
          ctx.fillStyle = '#0B2239';
        } else {
          const f = this.food[idx];
          const r = Math.round(11 + f * 9);
          const g = Math.round(17 + f * 48);
          const b = Math.round(23 + f * 26);
          ctx.fillStyle = `rgb(${r},${g},${b})`;
        }
        ctx.fillRect(
          Math.floor(gx * cellW),
          Math.floor(gy * cellH),
          Math.ceil(cellW) + 1,
          Math.ceil(cellH) + 1,
        );
      }
    }

    const scaleX = width / this.worldW;
    const scaleY = height / this.worldH;

    // Render agents
    for (const a of this.agents) {
      const px = a.x * scaleX;
      const py = a.y * scaleY;
      const angle = Math.atan2(a.vy, a.vx);

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(angle);

      if (a.species === 'prey') {
        // Soft emerald capsule
        const size = 3.2 + clamp(a.energy, 0.2, 1.2) * 1.4;
        ctx.fillStyle = '#34D399';
        ctx.beginPath();
        ctx.ellipse(0, 0, size * 1.25, size * 0.78, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Sharp amber predator chevron
        const size = 5.4 + clamp(a.energy, 0.2, 1.3) * 1.6;
        ctx.fillStyle = '#F59E0B';
        ctx.beginPath();
        ctx.moveTo(size * 1.2, 0);
        ctx.lineTo(-size * 0.85, -size * 0.68);
        ctx.lineTo(-size * 0.45, 0);
        ctx.lineTo(-size * 0.85, size * 0.68);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  }
}
