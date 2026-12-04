import { lazy } from 'react';
import { parseBooleanParam, parseNumberParam } from '../../core/math';
import type { LabDefinition } from '../../core/types';
import { formatDayOfYear } from './cities';
import { GlobeMetricsPanel } from './GlobeMetrics';
import { GLOBE_DEFAULT_PARAMS, type GlobeMetrics, type GlobeParams } from './types';

const GlobeViewport = lazy(() => import('./GlobeViewport'));

export const globeLab: LabDefinition<GlobeParams, GlobeMetrics> = {
  id: 'globe',
  indexLabel: 'LAB 03',
  category: 'Tierra · WebGL 3D',
  title: 'Globo Planetario "¿Y si...?"',
  shortTitle: 'Globo 3D',
  tagline:
    'Altera el nivel del mar en GPU sobre costas reales, modifica la inclinación del eje terrestre y explora el impacto en ciudades y estaciones.',
  accentColor: '#60A5FA',
  interactionHint: 'Arrastra para rotar el planeta · Rueda para acercar · Clic en una ciudad en Datos',
  defaultParams: GLOBE_DEFAULT_PARAMS,
  controls: [
    {
      type: 'range',
      key: 'seaLevel',
      label: 'Cambio del nivel del mar',
      min: -120,
      max: 70,
      step: 1,
      format: (v) => `${v > 0 ? '+' : ''}${v.toFixed(0)} m`,
      hint: 'De -120 m (Edad de Hielo) hasta +70 m (deshielo completo de Groenlandia y Antártida).',
    },
    {
      type: 'range',
      key: 'axialTilt',
      label: 'Inclinación axial (oblicuidad)',
      min: 0,
      max: 75,
      step: 0.5,
      format: (v) => `${v.toFixed(1)}°`,
      hint: 'Desplaza dinámicamente los Trópicos (naranja) y los Círculos Polares (azul).',
    },
    {
      type: 'range',
      key: 'dayOfYear',
      label: 'Época del año',
      min: 1,
      max: 365,
      step: 1,
      format: (v) => formatDayOfYear(v),
    },
    {
      type: 'toggle',
      key: 'showClimateLines',
      label: 'Mostrar trópicos y círculos polares',
    },
    {
      type: 'toggle',
      key: 'showCities',
      label: 'Marcadores de ciudades costeras',
    },
    {
      type: 'toggle',
      key: 'autoRotate',
      label: 'Rotación solar continua',
    },
  ],
  actions: [
    { id: 'view-europe', label: 'Enfocar Europa', command: 'view-europe' },
    { id: 'view-poles', label: 'Enfocar Ártico', command: 'view-poles' },
  ],
  presets: [
    {
      id: 'present-day',
      title: 'Tierra actual (Solsticio de junio)',
      badge: 'Referencia',
      description:
        'Nivel del mar actual (0 m) con la oblicuidad real de 23.5° iluminando el polo norte durante 24 horas.',
      observe:
        'Fíjate en la banda de crepúsculo y las luces nocturnas sobre el hemisferio en sombra.',
      params: {
        seaLevel: 0,
        axialTilt: 23.5,
        dayOfYear: 172,
        showClimateLines: true,
        showCities: true,
      },
    },
    {
      id: 'full-melt',
      title: '¿Y si se derrite todo el hielo? (+66 m)',
      badge: 'Escenario extremo',
      description:
        'Si los casquetes de Groenlandia y la Antártida se fundieran por completo, el océano subiría cerca de 66 metros.',
      observe:
        'Abre Datos para ver cuántas megaciudades costeras quedan sumergidas y haz clic en Ámsterdam o Miami.',
      params: {
        seaLevel: 66,
        axialTilt: 23.5,
        dayOfYear: 172,
        showCities: true,
      },
    },
    {
      id: 'ice-age',
      title: 'Último Máximo Glacial (-120 m)',
      badge: 'Hace 20.000 años',
      description:
        'Con gran parte del agua atrapada en glaciares, emergen plataformas continentales como Doggerland, Beringia y Sonda.',
      observe:
        'Acerca la cámara al Mar del Norte, el Sudeste Asiático o el Estrecho de Bering para ver los puentes terrestres.',
      params: {
        seaLevel: -120,
        axialTilt: 22.5,
        dayOfYear: 172,
        showCities: false,
      },
    },
    {
      id: 'extreme-tilt',
      title: '¿Y si la Tierra se inclinara 55°?',
      badge: 'Astronomía',
      description:
        'Con una oblicuidad extrema, los trópicos y círculos polares se cruzan: medio planeta sufriría días y noches eternas.',
      observe:
        'Desliza Época del año de Enero a Junio y observa el cambio radical de horas de luz a 40° N.',
      params: {
        seaLevel: 0,
        axialTilt: 55,
        dayOfYear: 172,
        showClimateLines: true,
      },
    },
  ],
  serializeParams: (p) => ({
    sea: String(Math.round(p.seaLevel)),
    tilt: p.axialTilt.toFixed(1),
    day: String(Math.round(p.dayOfYear)),
    clim: p.showClimateLines ? '1' : '0',
    cit: p.showCities ? '1' : '0',
  }),
  parseParams: (s) => {
    const out: Partial<GlobeParams> = {};
    const seaLevel = parseNumberParam(s, 'sea', -120, 70);
    const axialTilt = parseNumberParam(s, 'tilt', 0, 75);
    const dayOfYear = parseNumberParam(s, 'day', 1, 365);
    const showClimateLines = parseBooleanParam(s, 'clim');
    const showCities = parseBooleanParam(s, 'cit');
    if (seaLevel !== undefined) out.seaLevel = seaLevel;
    if (axialTilt !== undefined) out.axialTilt = axialTilt;
    if (dayOfYear !== undefined) out.dayOfYear = dayOfYear;
    if (showClimateLines !== undefined) out.showClimateLines = showClimateLines;
    if (showCities !== undefined) out.showCities = showCities;
    return out;
  },
  Viewport: GlobeViewport,
  MetricsPanel: GlobeMetricsPanel,
};
