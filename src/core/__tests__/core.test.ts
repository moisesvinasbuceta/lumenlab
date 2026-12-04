import { describe, expect, it } from 'vitest';
import { createSeededRng } from '../math';
import { buildEmbedSnippet, buildLabUrl, readRouteFromLocation } from '../urlState';
import { computeDaylightHours, computeSolarDeclination, getCityStatus } from '../../labs/globe/cities';
import { EcosystemEngine, ECOSYSTEM_DEFAULT_PARAMS } from '../../labs/ecosystem/engine';
import { computeTideHeightM, TIDAL_PERIOD_HOURS, TidesEngine } from '../../labs/tides/engine';
import { TIDE_DEFAULT_PARAMS } from '../../labs/tides/types';
import { WavesEngine, WAVES_DEFAULT_PARAMS } from '../../labs/waves/engine';

describe('URL state & embed helpers', () => {
  it('builds and parses lab URLs cleanly', () => {
    const url = buildLabUrl('https://lumenlab.dev/', 'globe', { sea: '40', tilt: '23.5' }, { embed: true });
    expect(url).toContain('lab=globe');
    expect(url).toContain('embed=1');
    expect(url).toContain('sea=40');

    const parsed = readRouteFromLocation({ search: `?${url.split('?')[1]}` });
    expect(parsed.labId).toBe('globe');
    expect(parsed.embed).toBe(true);
    expect(parsed.search.get('sea')).toBe('40');
  });

  it('generates valid iframe embed snippet', () => {
    const html = buildEmbedSnippet('https://lumenlab.dev/?lab=waves&embed=1', 'Ondas 2D', 600);
    expect(html).toContain('<iframe');
    expect(html).toContain('height="600"');
    expect(html).toContain('lab=waves&embed=1');
  });
});

describe('WavesEngine physics stability', () => {
  it('stays numerically bounded after 120 simulation steps', () => {
    const engine = new WavesEngine(96, 64);
    engine.loadScene('double-slit');
    engine.injectPulse(0.25, 0.5, 1.8);

    for (let i = 0; i < 120; i++) {
      engine.step(WAVES_DEFAULT_PARAMS, 2);
    }

    const metrics = engine.getMetrics(WAVES_DEFAULT_PARAMS);
    expect(Number.isFinite(metrics.fieldEnergy)).toBe(true);
    expect(metrics.fieldEnergy).toBeGreaterThan(0);
    expect(metrics.fieldEnergy).toBeLessThan(1000);
    expect(metrics.waveform).toHaveLength(120);
  });
});

describe('EcosystemEngine determinism & dynamics', () => {
  it('produces identical trajectories for the same seed', () => {
    const rngA = createSeededRng(123);
    const rngB = createSeededRng(123);
    expect(rngA()).toBe(rngB());

    const eco1 = new EcosystemEngine();
    const eco2 = new EcosystemEngine();
    eco1.loadScene('balanced', 42);
    eco2.loadScene('balanced', 42);

    eco1.step(ECOSYSTEM_DEFAULT_PARAMS, 30);
    eco2.step(ECOSYSTEM_DEFAULT_PARAMS, 30);

    const m1 = eco1.getMetrics();
    const m2 = eco2.getMetrics();
    expect(m1.preyCount).toBe(m2.preyCount);
    expect(m1.predatorCount).toBe(m2.predatorCount);
    expect(m1.preyCount).toBeGreaterThan(0);
  });
});

describe('Globe astronomy & coastal city risk math', () => {
  it('computes realistic solstice solar declination and Arctic midnight sun', () => {
    const juneDecl = computeSolarDeclination(172, 23.5);
    expect(juneDecl).toBeGreaterThan(22.5);
    expect(juneDecl).toBeLessThanOrEqual(23.5);

    const arcticSummerHours = computeDaylightHours(66.5, juneDecl);
    expect(arcticSummerHours).toBeGreaterThan(22);

    const equinoxHours = computeDaylightHours(40, computeSolarDeclination(80, 23.5));
    expect(equinoxHours).toBeCloseTo(12, 0);
  });

  it('classifies coastal cities accurately against sea-level rise', () => {
    expect(getCityStatus(2, 0)).toBe('risk');
    expect(getCityStatus(2, 5)).toBe('submerged');
    expect(getCityStatus(657, 66)).toBe('safe');
  });
});

describe('TidesEngine Atlantic M2 tide & pollutant dispersion', () => {
  it('completes a full M2 semi-diurnal cycle every 12.42 hours', () => {
    const low = computeTideHeightM(0, 4.0);
    const high = computeTideHeightM(TIDAL_PERIOD_HOURS / 2, 4.0);
    const nextLow = computeTideHeightM(TIDAL_PERIOD_HOURS, 4.0);
    expect(low).toBeCloseTo(-2.0, 2);
    expect(high).toBeCloseTo(2.0, 2);
    expect(nextLow).toBeCloseTo(-2.0, 2);
  });

  it('advects, diffuses, and strands pollutant stably over 12 simulated hours', () => {
    const tides = new TidesEngine(120, 76);
    tides.loadScene('ria');
    const initial = tides.getMetrics(TIDE_DEFAULT_PARAMS);
    expect(initial.inWaterMass).toBeGreaterThan(0);

    for (let i = 0; i < 240; i++) {
      tides.step(TIDE_DEFAULT_PARAMS, 0.05);
    }

    const after12h = tides.getMetrics(TIDE_DEFAULT_PARAMS);
    expect(after12h.hoursElapsed).toBeGreaterThan(12);
    expect(Number.isFinite(after12h.affectedAreaKm2)).toBe(true);
    expect(after12h.inWaterPct + after12h.strandedPct + after12h.lostOrDecayedPct).toBeCloseTo(100, 1);
    expect(after12h.history.length).toBeGreaterThan(10);
  });
});
