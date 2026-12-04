import { clamp } from '../../core/math';

export type CoastalCity = {
  id: string;
  name: string;
  country: string;
  lat: number;
  lon: number;
  elevationM: number;
};

export const COASTAL_CITIES: readonly CoastalCity[] = [
  { id: 'venice', name: 'Venecia', country: 'IT', lat: 45.44, lon: 12.32, elevationM: 1 },
  { id: 'new-orleans', name: 'Nueva Orleans', country: 'US', lat: 29.95, lon: -90.07, elevationM: 1 },
  { id: 'amsterdam', name: 'Ámsterdam', country: 'NL', lat: 52.37, lon: 4.89, elevationM: 2 },
  { id: 'miami', name: 'Miami', country: 'US', lat: 25.76, lon: -80.19, elevationM: 2 },
  { id: 'shanghai', name: 'Shanghái', country: 'CN', lat: 31.23, lon: 121.47, elevationM: 4 },
  { id: 'dhaka', name: 'Daca', country: 'BD', lat: 23.81, lon: 90.41, elevationM: 4 },
  { id: 'alexandria', name: 'Alejandría', country: 'EG', lat: 31.2, lon: 29.92, elevationM: 5 },
  { id: 'tokyo', name: 'Tokio', country: 'JP', lat: 35.68, lon: 139.69, elevationM: 6 },
  { id: 'new-york', name: 'Nueva York', country: 'US', lat: 40.71, lon: -74.01, elevationM: 10 },
  { id: 'london', name: 'Londres', country: 'UK', lat: 51.51, lon: -0.13, elevationM: 11 },
  { id: 'rio', name: 'Río de Janeiro', country: 'BR', lat: -22.91, lon: -43.17, elevationM: 11 },
  { id: 'barcelona', name: 'Barcelona', country: 'ES', lat: 41.39, lon: 2.17, elevationM: 12 },
  { id: 'buenos-aires', name: 'Buenos Aires', country: 'AR', lat: -34.6, lon: -58.38, elevationM: 18 },
  { id: 'sydney', name: 'Sídney', country: 'AU', lat: -33.87, lon: 151.21, elevationM: 19 },
  { id: 'lisbon', name: 'Lisboa', country: 'PT', lat: 38.72, lon: -9.14, elevationM: 28 },
  { id: 'madrid', name: 'Madrid', country: 'ES', lat: 40.42, lon: -3.7, elevationM: 657 },
];

export type CityStatus = 'safe' | 'risk' | 'submerged';

export function getCityStatus(elevationM: number, seaLevelM: number): CityStatus {
  const margin = elevationM - seaLevelM;
  if (margin <= 0) return 'submerged';
  if (margin <= 6) return 'risk';
  return 'safe';
}

/**
 * Converts geographic (lat, lon) in degrees to 3D Cartesian coordinates
 * matching Three.js SphereGeometry UV mapping.
 */
export function latLonToXYZ(latDeg: number, lonDeg: number, radius: number): [number, number, number] {
  const phi = ((90 - latDeg) * Math.PI) / 180;
  const theta = ((lonDeg + 180) * Math.PI) / 180;
  const x = -radius * Math.sin(phi) * Math.cos(theta);
  const z = radius * Math.sin(phi) * Math.sin(theta);
  const y = radius * Math.cos(phi);
  return [x, y, z];
}

/**
 * Computes solar declination in degrees for a given day of year (1..365)
 * and axial tilt (obliquity) in degrees.
 */
export function computeSolarDeclination(dayOfYear: number, axialTiltDeg: number): number {
  const orbitalAngle = ((2 * Math.PI) / 365) * (dayOfYear - 80); // ~March 21 vernal equinox
  const tiltRad = (clamp(axialTiltDeg, 0, 89) * Math.PI) / 180;
  const sinDecl = Math.sin(tiltRad) * Math.sin(orbitalAngle);
  return (Math.asin(clamp(sinDecl, -1, 1)) * 180) / Math.PI;
}

/**
 * Estimates daylight hours at a given latitude (degrees) for a given solar declination.
 */
export function computeDaylightHours(latDeg: number, declDeg: number): number {
  const latRad = (latDeg * Math.PI) / 180;
  const declRad = (declDeg * Math.PI) / 180;
  const cosH0 = -Math.tan(latRad) * Math.tan(declRad);
  if (cosH0 <= -1) return 24;
  if (cosH0 >= 1) return 0;
  return (2 * Math.acos(cosH0) * 180) / (Math.PI * 15);
}

export function formatDayOfYear(day: number): string {
  const months = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
  const daysInMonth = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let rem = clamp(Math.round(day), 1, 365);
  for (let m = 0; m < 12; m++) {
    if (rem <= daysInMonth[m]) {
      return `${rem} ${months[m]}`;
    }
    rem -= daysInMonth[m];
  }
  return '31 Dic';
}
