import * as THREE from 'three';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import landAtlas from 'world-atlas/land-110m.json';
import { clamp } from '../../core/math';
import { COASTAL_CITIES } from './cities';

export type EarthTexturesBundle = {
  heightTexture: THREE.DataTexture;
  nightTexture: THREE.CanvasTexture;
  computeLandPercent: (seaLevelM: number) => number;
};

type MountainCenter = {
  lat: number;
  lon: number;
  radiusDeg: number;
  boost: number;
};

// Major real orogenic belts & plateaus to enrich the distance-to-coast elevation field
const MOUNTAIN_CENTERS: readonly MountainCenter[] = [
  { lat: 31, lon: 86, radiusDeg: 18, boost: 0.36 }, // Himalayas / Tibet
  { lat: -18, lon: -69, radiusDeg: 14, boost: 0.28 }, // Central Andes
  { lat: -38, lon: -71, radiusDeg: 11, boost: 0.22 }, // Southern Andes
  { lat: 43, lon: -110, radiusDeg: 15, boost: 0.22 }, // Rockies
  { lat: 46, lon: 10, radiusDeg: 8, boost: 0.18 }, // Alps
  { lat: 9, lon: 39, radiusDeg: 10, boost: 0.18 }, // Ethiopian Highlands
  { lat: 73, lon: -42, radiusDeg: 14, boost: 0.25 }, // Greenland Ice Sheet
  { lat: -82, lon: 20, radiusDeg: 22, boost: 0.3 }, // East Antarctica
];

// Low-lying coastal basins/deltas especially vulnerable to +10..+70m sea-level rise
const LOWLAND_BASINS: readonly MountainCenter[] = [
  { lat: 52.3, lon: 5.5, radiusDeg: 5.5, boost: -0.1 }, // Netherlands / North Sea plain
  { lat: 23.5, lon: 90.0, radiusDeg: 6.5, boost: -0.11 }, // Ganges-Brahmaputra Delta
  { lat: 27.5, lon: -81.5, radiusDeg: 5.5, boost: -0.1 }, // Florida peninsula
  { lat: -3.0, lon: -58.0, radiusDeg: 12.0, boost: -0.09 }, // Amazon basin
  { lat: 30.5, lon: 31.2, radiusDeg: 5.0, boost: -0.09 }, // Nile Delta
  { lat: 31.0, lon: 119.5, radiusDeg: 6.0, boost: -0.09 }, // Yangtze Delta
];

let cachedBundle: EarthTexturesBundle | null = null;

function drawGeoRings(
  ctx: CanvasRenderingContext2D,
  rings: number[][][],
  width: number,
  height: number,
): void {
  for (const ring of rings) {
    if (ring.length < 3) continue;
    ctx.beginPath();
    for (let i = 0; i < ring.length; i++) {
      const [lon, lat] = ring[i];
      const x = ((lon + 180) / 360) * width;
      const y = ((90 - lat) / 180) * height;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  }
}

export function getEarthTextures(): EarthTexturesBundle {
  if (cachedBundle) return cachedBundle;

  const width = 1024;
  const height = 512;

  const topology = landAtlas as unknown as Topology<{ land: GeometryCollection }>;
  const landGeo = feature(topology, topology.objects.land);

  const renderMask = (blurPx: number): Uint8ClampedArray => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, width, height);
    if (blurPx > 0) {
      ctx.filter = `blur(${blurPx}px)`;
    }
    ctx.fillStyle = '#FFFFFF';

    const drawGeom = (geom: GeoJSON.Geometry) => {
      if (geom.type === 'Polygon') {
        drawGeoRings(ctx, geom.coordinates, width, height);
      } else if (geom.type === 'MultiPolygon') {
        for (const poly of geom.coordinates) {
          drawGeoRings(ctx, poly, width, height);
        }
      } else if (geom.type === 'GeometryCollection') {
        for (const g of geom.geometries) drawGeom(g);
      }
    };

    for (const f of landGeo.features) {
      if (f.geometry) drawGeom(f.geometry);
    }

    return ctx.getImageData(0, 0, width, height).data;
  };

  // Multi-scale coastal distance proxies: crisp mask + shelf blur + continental interior blur
  const crisp = renderMask(0);
  const nearBlur = renderMask(6);
  const midBlur = renderMask(18);
  const farBlur = renderMask(42);

  // Encoded elevation in [0..255]:
  // 128 = 0m sea level;
  // Below 128: [0..128] maps [-600m .. 0m] (non-linear shelf sensitivity for -120m..0m)
  // Above 128: [128..255] maps [0m .. +4000m] (fine coastal sensitivity for 0m..+70m)
  const heightPixels = new Uint8Array(width * height * 4);
  const elevationMetersSample = new Float32Array(width * height);

  // Precompute spherical area weighted histogram for exact land % readout
  const seaLevelBins = new Float64Array(201); // -120m to +80m in 1m steps
  let totalSphericalWeight = 0;

  for (let y = 0; y < height; y++) {
    const lat = 90 - ((y + 0.5) / height) * 180;
    const latWeight = Math.max(0.01, Math.cos((lat * Math.PI) / 180));

    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const p4 = idx * 4;
      const lon = ((x + 0.5) / width) * 360 - 180;

      const isLand = crisp[p4] > 120;
      const b1 = nearBlur[p4] / 255;
      const b2 = midBlur[p4] / 255;
      const b3 = farBlur[p4] / 255;

      // Subtle deterministic fractal texture so coastlines/shelves feel organic
      const n1 = Math.sin(lon * 0.37 + lat * 0.29) * Math.cos(lat * 0.51 - lon * 0.21);
      const n2 = Math.sin(lon * 0.93 - lat * 0.77) * 0.5;
      const microNoise = (n1 + n2) * 0.025;

      let elevM = 0;
      if (isLand) {
        // Interior distance proxy: coasts near 0..45m, continental interiors 100..900m
        const coastFactor = clamp((b1 - 0.45) * 1.85, 0, 1);
        const interiorFactor = clamp((b2 - 0.35) * 1.45, 0, 1);
        const deepInterior = clamp((b3 - 0.35) * 1.4, 0, 1);

        let hNorm = coastFactor * 0.14 + interiorFactor * 0.32 + deepInterior * 0.26 + microNoise;

        for (const m of MOUNTAIN_CENTERS) {
          const dLat = lat - m.lat;
          const dLon = lon - m.lon;
          const d2 = dLat * dLat + dLon * dLon;
          const r2 = m.radiusDeg * m.radiusDeg;
          if (d2 < r2 * 2.5) {
            hNorm += m.boost * Math.exp(-d2 / (r2 * 0.65));
          }
        }
        for (const b of LOWLAND_BASINS) {
          const dLat = lat - b.lat;
          const dLon = lon - b.lon;
          const d2 = dLat * dLat + dLon * dLon;
          const r2 = b.radiusDeg * b.radiusDeg;
          if (d2 < r2 * 2.2) {
            hNorm += b.boost * Math.exp(-d2 / (r2 * 0.55));
          }
        }

        hNorm = clamp(hNorm, 0.004, 1.0);
        // Non-linear mapping so low elevations (0..100m) have rich precision in the shader
        elevM = Math.pow(hNorm, 2.05) * 3200;
      } else {
        // Ocean bathymetry: shelf close to shore is shallow (-5m..-140m), deep ocean down to -3200m
        const shelf = clamp(b1 * 1.4 + b2 * 0.65, 0, 1);
        const depthNorm = clamp(1 - shelf - microNoise * 0.8, 0.01, 1);
        elevM = -Math.pow(depthNorm, 2.15) * 3200;
      }

      elevationMetersSample[idx] = elevM;

      // Encode signed elevation non-linearly into 0..255 with 128 = 0m
      const signed = Math.sign(elevM) * Math.pow(Math.min(1, Math.abs(elevM) / 3200), 0.45);
      const encoded = clamp(Math.round(128 + signed * 127), 0, 255);

      // R: elevation, G: crisp land mask, B: aridity proxy (subtropical dry belt), A: 255
      const subtropicDry = Math.exp(-Math.pow((Math.abs(lat) - 24) / 11, 2));
      const aridity = clamp(
        subtropicDry * (lon > -20 && lon < 75 ? 1.0 : 0.65) + microNoise * 2,
        0,
        1,
      );

      heightPixels[p4] = encoded;
      heightPixels[p4 + 1] = isLand ? 255 : 0;
      heightPixels[p4 + 2] = Math.round(aridity * 255);
      heightPixels[p4 + 3] = 255;

      totalSphericalWeight += latWeight;
      // Add to histogram bucket for quick cumulative land %
      const binIdx = clamp(Math.floor(elevM) + 120, 0, 200);
      seaLevelBins[binIdx] += latWeight;
    }
  }

  // Build cumulative suffix sum: land area with elev >= seaLevelM
  const cumulativeAbove = new Float64Array(202);
  let acc = 0;
  for (let b = 200; b >= 0; b--) {
    acc += seaLevelBins[b];
    cumulativeAbove[b] = acc;
  }

  // Flip vertically for DataTexture WebGL orientation
  const flippedPixels = new Uint8Array(width * height * 4);
  const rowBytes = width * 4;
  for (let y = 0; y < height; y++) {
    const srcOffset = y * rowBytes;
    const dstOffset = (height - 1 - y) * rowBytes;
    flippedPixels.set(heightPixels.subarray(srcOffset, srcOffset + rowBytes), dstOffset);
  }

  const heightTexture = new THREE.DataTexture(
    flippedPixels,
    width,
    height,
    THREE.RGBAFormat,
  );
  heightTexture.wrapS = THREE.RepeatWrapping;
  heightTexture.wrapT = THREE.ClampToEdgeWrapping;
  heightTexture.minFilter = THREE.LinearFilter;
  heightTexture.magFilter = THREE.LinearFilter;
  heightTexture.needsUpdate = true;

  // Build night city lights canvas texture
  const nightCanvas = document.createElement('canvas');
  nightCanvas.width = 512;
  nightCanvas.height = 256;
  const nCtx = nightCanvas.getContext('2d')!;
  nCtx.fillStyle = '#000000';
  nCtx.fillRect(0, 0, 512, 256);

  const majorClusters: Array<[number, number, number]> = [
    ...COASTAL_CITIES.map((c): [number, number, number] => [c.lat, c.lon, 9]),
    [48.8, 2.3, 10], // Paris
    [52.5, 13.4, 9], // Berlin
    [41.9, 12.5, 8], // Rome
    [55.7, 37.6, 10], // Moscow
    [34.0, -118.2, 10], // LA
    [41.8, -87.6, 9], // Chicago
    [19.4, -99.1, 10], // Mexico City
    [-23.5, -46.6, 10], // Sao Paulo
    [28.6, 77.2, 11], // Delhi
    [19.0, 72.8, 10], // Mumbai
    [39.9, 116.4, 11], // Beijing
    [37.5, 127.0, 9], // Seoul
    [1.3, 103.8, 8], // Singapore
    [-6.2, 106.8, 9], // Jakarta
    [6.5, 3.4, 8], // Lagos
    [-26.2, 28.0, 8], // Johannesburg
    [30.0, 31.2, 9], // Cairo
    [25.2, 55.3, 8], // Dubai
  ];

  for (const [lat, lon, r] of majorClusters) {
    const cx = ((lon + 180) / 360) * 512;
    const cy = ((90 - lat) / 180) * 256;
    const grad = nCtx.createRadialGradient(cx, cy, 0.5, cx, cy, r);
    grad.addColorStop(0, 'rgba(255, 212, 132, 0.95)');
    grad.addColorStop(0.45, 'rgba(251, 168, 72, 0.45)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    nCtx.fillStyle = grad;
    nCtx.beginPath();
    nCtx.arc(cx, cy, r, 0, Math.PI * 2);
    nCtx.fill();
  }

  const nightTexture = new THREE.CanvasTexture(nightCanvas);
  nightTexture.wrapS = THREE.RepeatWrapping;
  nightTexture.wrapT = THREE.ClampToEdgeWrapping;
  nightTexture.needsUpdate = true;

  cachedBundle = {
    heightTexture,
    nightTexture,
    computeLandPercent: (seaLevelM: number) => {
      const idx = clamp(Math.round(seaLevelM) + 120, 0, 200);
      return (cumulativeAbove[idx] / totalSphericalWeight) * 100;
    },
  };

  return cachedBundle;
}
