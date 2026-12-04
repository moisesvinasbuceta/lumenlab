export type TideSceneId = 'ria' | 'storm' | 'harbor' | 'bay';

export type PollutantType = 'oil' | 'chemical' | 'pellets';

export type TideTool = 'spill' | 'leak' | 'boom' | 'erase-boom';

export type TidesParams = {
  scene: TideSceneId;
  pollutant: PollutantType;
  tool: TideTool;
  tidalRange: number; // meters peak-to-trough (e.g. 1.5m neap to 4.2m spring Atlantic)
  diffusivity: number; // eddy diffusion coefficient D (m^2/s)
  windSpeed: number; // km/h
  windAngleDeg: number; // degrees (0 = East/onshore into ria, 180 = West/offshore)
  riverFlow: number; // freshwater outflow factor (0..1)
  showVectors: boolean;
};

export type TideHistoryPoint = {
  hours: number;
  tideHeightM: number;
  inWaterPct: number;
  strandedPct: number;
  decayedPct: number;
  affectedKm2: number;
};

export type TidesMetrics = {
  hoursElapsed: number;
  tideHeightM: number;
  tidePhaseLabel: string;
  maxCurrentMs: number;
  affectedAreaKm2: number;
  inWaterMass: number;
  strandedMass: number;
  inWaterPct: number;
  strandedPct: number;
  lostOrDecayedPct: number;
  peakConcentration: number;
  history: TideHistoryPoint[];
};

export const TIDE_DEFAULT_PARAMS: TidesParams = {
  scene: 'ria',
  pollutant: 'oil',
  tool: 'spill',
  tidalRange: 3.4,
  diffusivity: 28,
  windSpeed: 18,
  windAngleDeg: 15,
  riverFlow: 0.35,
  showVectors: true,
};

export const POLLUTANT_SPECS: Record<
  PollutantType,
  {
    label: string;
    halfLifeHours: number;
    diffScale: number;
    windFactor: number;
    stickiness: number;
    refloatRate: number;
  }
> = {
  oil: {
    label: 'Fuel / Crudo pesado',
    halfLifeHours: 72,
    diffScale: 0.75,
    windFactor: 0.032,
    stickiness: 0.24,
    refloatRate: 0.015,
  },
  chemical: {
    label: 'Químico soluble',
    halfLifeHours: 22,
    diffScale: 1.55,
    windFactor: 0.012,
    stickiness: 0.05,
    refloatRate: 0.12,
  },
  pellets: {
    label: 'Microplásticos / Pellets',
    halfLifeHours: 9999,
    diffScale: 0.95,
    windFactor: 0.038,
    stickiness: 0.32,
    refloatRate: 0.04,
  },
};
