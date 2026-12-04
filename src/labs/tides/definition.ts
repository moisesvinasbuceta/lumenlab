import { lazy } from 'react';
import { parseBooleanParam, parseEnumParam, parseNumberParam } from '../../core/math';
import type { LabDefinition } from '../../core/types';
import { TidesMetricsPanel } from './TidesMetrics';
import {
  TIDE_DEFAULT_PARAMS,
  type PollutantType,
  type TideSceneId,
  type TideTool,
  type TidesMetrics,
  type TidesParams,
} from './types';

const TidesViewport = lazy(() => import('./TidesViewport'));

const SCENES: readonly TideSceneId[] = ['ria', 'storm', 'harbor', 'bay'];
const POLLUTANTS: readonly PollutantType[] = ['oil', 'chemical', 'pellets'];
const TOOLS: readonly TideTool[] = ['spill', 'leak', 'boom', 'erase-boom'];

export const tidesLab: LabDefinition<TidesParams, TidesMetrics> = {
  id: 'tides',
  indexLabel: 'LAB 04',
  category: 'Oceanografía · EDP 2D',
  title: 'Mareas Atlánticas y Vertidos',
  shortTitle: 'Mareas y Vertido',
  tagline:
    'Simula la dispersión de un contaminante en una ría atlántica mediante la ecuación de advección-difusión con ciclos de marea M2 (12,42 h), viento y varamiento costero.',
  accentColor: '#2DD4BF',
  interactionHint: 'Haz clic en el mar para verter contaminante, coloca una fuga continua o despliega barreras absorbentes',
  defaultParams: TIDE_DEFAULT_PARAMS,
  controls: [
    {
      type: 'segmented',
      key: 'tool',
      label: 'Acción sobre el mapa',
      options: [
        { value: 'spill', label: 'Vertido' },
        { value: 'leak', label: 'Fuga' },
        { value: 'boom', label: 'Barrera' },
        { value: 'erase-boom', label: 'Quitar' },
      ],
      hint: 'Dibuja barreras anticontaminación amarillas para proteger playas o desviar la mancha.',
    },
    {
      type: 'segmented',
      key: 'pollutant',
      label: 'Tipo de contaminante',
      options: [
        { value: 'oil', label: 'Fuel' },
        { value: 'chemical', label: 'Químico' },
        { value: 'pellets', label: 'Pellets' },
      ],
    },
    {
      type: 'range',
      key: 'tidalRange',
      label: 'Carrera de marea (pleamar–bajamar)',
      min: 1.2,
      max: 4.4,
      step: 0.1,
      unit: 'm',
      hint: 'Mareas muertas (~1,5 m) frente a mareas vivas atlánticas (~4,0 m).',
    },
    {
      type: 'range',
      key: 'diffusivity',
      label: 'Difusión turbulenta (D)',
      min: 6,
      max: 65,
      step: 1,
      unit: 'm²/s',
    },
    {
      type: 'range',
      key: 'windSpeed',
      label: 'Velocidad del viento',
      min: 0,
      max: 60,
      step: 2,
      unit: 'km/h',
      hint: 'Aplica deriva superficial (~3% del viento, regla estándar de Salvamento Marítimo).',
    },
    {
      type: 'range',
      key: 'windAngleDeg',
      label: 'Dirección hacia donde empuja el viento',
      min: -180,
      max: 180,
      step: 15,
      format: (v) => `${v}°`,
      hint: '0° empuja hacia el interior de la ría (Este); ±180° saca el vertido mar adentro (Oeste).',
    },
    {
      type: 'range',
      key: 'riverFlow',
      label: 'Caudal fluvial de la ría',
      min: 0,
      max: 1,
      step: 0.05,
      format: (v) => `${Math.round(v * 100)}%`,
    },
    {
      type: 'toggle',
      key: 'showVectors',
      label: 'Mostrar vectores de corriente',
    },
  ],
  actions: [
    { id: 'advance-6h', label: 'Avanzar +6 h', command: 'advance-6h' },
    { id: 'clear-spill', label: 'Limpiar vertido', command: 'clear-spill' },
    { id: 'clear-booms', label: 'Retirar barreras', command: 'clear-booms' },
  ],
  presets: [
    {
      id: 'ria',
      title: 'Vertido de fuel en Ría Atlántica',
      badge: 'Marea viva',
      description:
        'Un vertido cerca de las islas exteriores entra con la marea creciente, se acelera en los estrechos y amenaza las playas intermareales.',
      observe:
        'Fíjate en cómo al bajar la marea emerge la franja arenosa intermareal y parte del fuel queda varado en rojo.',
      params: {
        scene: 'ria',
        pollutant: 'oil',
        tidalRange: 3.4,
        diffusivity: 28,
        windSpeed: 18,
        windAngleDeg: 15,
        riverFlow: 0.35,
      },
    },
    {
      id: 'storm',
      title: 'Temporal del SW + Marea Viva',
      badge: 'Alerta costera',
      description:
        'Viento intenso de 52 km/h empujando hacia la costa combinado con marea viva de 4,2 m: escenario crítico de llegada masiva a costa.',
      observe:
        'Usa la herramienta Barrera para intentar proteger una de las ensenadas y compara el % varado en Datos.',
      params: {
        scene: 'storm',
        pollutant: 'oil',
        tidalRange: 4.2,
        diffusivity: 38,
        windSpeed: 52,
        windAngleDeg: -15,
        riverFlow: 0.2,
      },
    },
    {
      id: 'harbor',
      title: 'Fuga continua en puerto con espigones',
      badge: 'Retención',
      description:
        'Un vertido químico constante dentro de una dársena protegida muestra la baja renovación de agua en zonas semicerradas.',
      observe:
        'Pulsa Avanzar +6 h varias veces y observa cómo la concentración dentro del puerto apenas se limpia entre ciclos.',
      params: {
        scene: 'harbor',
        pollutant: 'chemical',
        tidalRange: 2.8,
        diffusivity: 32,
        windSpeed: 10,
        windAngleDeg: 0,
        riverFlow: 0.1,
      },
    },
    {
      id: 'bay',
      title: 'Pellets plásticos en bahía y marisma',
      badge: 'Persistente',
      description:
        'Contaminante no biodegradable (t½ = ∞) que sube con la pleamar hasta la laguna interior y se acumula en las playas.',
      observe:
        'En la pestaña Datos verás que la curva de degradación queda en 0%: todo acaba flotando o varado en costa.',
      params: {
        scene: 'bay',
        pollutant: 'pellets',
        tidalRange: 3.6,
        diffusivity: 24,
        windSpeed: 24,
        windAngleDeg: 0,
        riverFlow: 0.15,
      },
    },
  ],
  serializeParams: (p) => ({
    scene: p.scene,
    pol: p.pollutant,
    tr: p.tidalRange.toFixed(1),
    d: String(Math.round(p.diffusivity)),
    ws: String(Math.round(p.windSpeed)),
    wa: String(Math.round(p.windAngleDeg)),
    rf: p.riverFlow.toFixed(2),
    vec: p.showVectors ? '1' : '0',
  }),
  parseParams: (s) => {
    const out: Partial<TidesParams> = {};
    const scene = parseEnumParam(s, 'scene', SCENES);
    const pollutant = parseEnumParam(s, 'pol', POLLUTANTS);
    const tool = parseEnumParam(s, 'tool', TOOLS);
    const tidalRange = parseNumberParam(s, 'tr', 1.2, 4.4);
    const diffusivity = parseNumberParam(s, 'd', 6, 65);
    const windSpeed = parseNumberParam(s, 'ws', 0, 60);
    const windAngleDeg = parseNumberParam(s, 'wa', -180, 180);
    const riverFlow = parseNumberParam(s, 'rf', 0, 1);
    const showVectors = parseBooleanParam(s, 'vec');
    if (scene) out.scene = scene;
    if (pollutant) out.pollutant = pollutant;
    if (tool) out.tool = tool;
    if (tidalRange !== undefined) out.tidalRange = tidalRange;
    if (diffusivity !== undefined) out.diffusivity = diffusivity;
    if (windSpeed !== undefined) out.windSpeed = windSpeed;
    if (windAngleDeg !== undefined) out.windAngleDeg = windAngleDeg;
    if (riverFlow !== undefined) out.riverFlow = riverFlow;
    if (showVectors !== undefined) out.showVectors = showVectors;
    return out;
  },
  Viewport: TidesViewport,
  MetricsPanel: TidesMetricsPanel,
};
