import { describe, expect, it } from 'vitest';
import { createSeededRng } from '../math';
import { buildEmbedSnippet, buildLabUrl, readRouteFromLocation } from '../urlState';
import { computeDaylightHours, computeSolarDeclination, getCityStatus } from '../../labs/globe/cities';
import { EcosystemEngine, ECOSYSTEM_DEFAULT_PARAMS } from '../../labs/ecosystem/engine';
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
