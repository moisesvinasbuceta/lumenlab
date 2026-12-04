import type { CityStatus } from './cities';

export type GlobeParams = {
  seaLevel: number;
  axialTilt: number;
  dayOfYear: number;
  showClimateLines: boolean;
  showCities: boolean;
  autoRotate: boolean;
};

export type GlobeCityTelemetry = {
  id: string;
  name: string;
  country: string;
  lat: number;
  lon: number;
  elevationM: number;
  marginM: number;
  status: CityStatus;
};

export type GlobeMetrics = {
  landPercent: number;
  oceanPercent: number;
  solarDeclinationDeg: number;
  daylightNorth40: number;
  daylightNorth66: number;
  submergedCities: number;
  atRiskCities: number;
  cities: GlobeCityTelemetry[];
};

export const GLOBE_DEFAULT_PARAMS: GlobeParams = {
  seaLevel: 0,
  axialTilt: 23.5,
  dayOfYear: 172,
  showClimateLines: true,
  showCities: true,
  autoRotate: true,
};
