import { lazy } from 'react';
import { parseEnumParam, parseNumberParam } from '../../core/math';
import type { LabDefinition } from '../../core/types';
import { EcosystemMetricsPanel } from './EcosystemMetrics';
import {
  ECOSYSTEM_DEFAULT_PARAMS,
  type EcoSceneId,
  type EcoTool,
  type EcosystemMetrics,
  type EcosystemParams,
} from './engine';

const EcosystemViewport = lazy(() => import('./EcosystemViewport'));

const SCENES: readonly EcoSceneId[] = ['balanced', 'islands', 'evolution', 'collapse'];
const TOOLS: readonly EcoTool[] = ['prey', 'predator', 'water', 'land'];

export const ecosystemLab: LabDefinition<EcosystemParams, EcosystemMetrics> = {
  id: 'ecosystem',
  indexLabel: 'LAB 02',
  category: 'Sistemas · Ecología',
  title: 'Ecosistemas y Evolución',
  shortTitle: 'Ecosistemas',
  tagline:
    'Observa ciclos depredador-presa, herencia de rasgos bajo selección natural y fragmentación de hábitats con gráficas en vivo.',
  accentColor: '#34D399',
  interactionHint: 'Pinta agua, tierra o suelta nuevas poblaciones directamente sobre el mapa',
  defaultParams: ECOSYSTEM_DEFAULT_PARAMS,
  controls: [
    {
      type: 'segmented',
      key: 'tool',
      label: 'Pincel interactivo',
      options: [
        { value: 'prey', label: '+ Presas' },
        { value: 'predator', label: '+ Depred.' },
        { value: 'water', label: 'Agua' },
        { value: 'land', label: 'Tierra' },
      ],
    },
    {
      type: 'range',
      key: 'plantGrowth',
      label: 'Tasa de regeneración vegetal',
      min: 0.1,
      max: 0.9,
      step: 0.02,
      format: (v) => `${Math.round(v * 100)}%`,
    },
    {
      type: 'range',
      key: 'preyRepro',
      label: 'Fertilidad de presas',
      min: 0.25,
      max: 0.95,
      step: 0.02,
      format: (v) => `${Math.round(v * 100)}%`,
    },
    {
      type: 'range',
      key: 'predatorMetabolism',
      label: 'Gasto energético depredador',
      min: 0.15,
      max: 0.75,
      step: 0.02,
      format: (v) => v.toFixed(2),
    },
    {
      type: 'range',
      key: 'mutationRate',
      label: 'Tasa de mutación genética',
      min: 0.0,
      max: 0.45,
      step: 0.02,
      format: (v) => `${Math.round(v * 100)}%`,
      hint: 'Mayor velocidad ayuda a escapar o cazar, pero consume más energía metabólica.',
    },
  ],
  actions: [
    { id: 'bloom', label: 'Primavera (+flora)', command: 'bloom' },
    { id: 'drought', label: 'Sequía (-flora)', command: 'drought' },
  ],
  presets: [
    {
      id: 'balanced',
      title: 'Equilibrio oscilatorio',
      badge: 'Lotka-Volterra',
      description:
        'Un ecosistema estable donde el crecimiento de presas alimenta el auge de depredadores y viceversa.',
      observe:
        'Abre la pestaña Datos y observa cómo la trayectoria en el espacio de fases dibuja bucles recurrentes.',
      params: {
        scene: 'balanced',
        plantGrowth: 0.42,
        preyRepro: 0.62,
        predatorMetabolism: 0.36,
        mutationRate: 0.14,
      },
    },
    {
      id: 'islands',
      title: 'Dos islas aisladas',
      badge: 'Biogeografía',
      description:
        'Un estrecho marino divide dos poblaciones que ya no pueden cruzarse, evolucionando de forma independiente.',
      observe:
        'Usa el pincel Tierra para abrir un puente terrestre entre ambas islas y ve qué ocurre tras el contacto.',
      params: {
        scene: 'islands',
        plantGrowth: 0.46,
        preyRepro: 0.64,
        predatorMetabolism: 0.36,
        mutationRate: 0.18,
      },
    },
    {
      id: 'evolution',
      title: 'Presión selectiva rápida',
      badge: 'Selección natural',
      description:
        'Alta mutación con vegetación más escasa: solo sobreviven los linajes con mejor equilibrio velocidad/consumo.',
      observe:
        'Vigila el indicador de Velocidad evolutiva durante 30 segundos para detectar la deriva del rasgo.',
      params: {
        scene: 'evolution',
        plantGrowth: 0.34,
        preyRepro: 0.68,
        predatorMetabolism: 0.32,
        mutationRate: 0.36,
      },
    },
    {
      id: 'collapse',
      title: 'Crisis por sobredepredación',
      badge: 'Colapso trófico',
      description:
        'Un exceso inicial de depredadores agota rápidamente a las presas y desencadena un cuello de botella crítico.',
      observe:
        'Intenta rescatar el ecosistema pulsando Primavera o inyectando presas antes de la extinción total.',
      params: {
        scene: 'collapse',
        plantGrowth: 0.4,
        preyRepro: 0.58,
        predatorMetabolism: 0.3,
        mutationRate: 0.12,
      },
    },
  ],
  serializeParams: (p) => ({
    scene: p.scene,
    pg: p.plantGrowth.toFixed(2),
    pr: p.preyRepro.toFixed(2),
    pm: p.predatorMetabolism.toFixed(2),
    mut: p.mutationRate.toFixed(2),
  }),
  parseParams: (s) => {
    const out: Partial<EcosystemParams> = {};
    const scene = parseEnumParam(s, 'scene', SCENES);
    const tool = parseEnumParam(s, 'tool', TOOLS);
    const plantGrowth = parseNumberParam(s, 'pg', 0.1, 0.9);
    const preyRepro = parseNumberParam(s, 'pr', 0.25, 0.95);
    const predatorMetabolism = parseNumberParam(s, 'pm', 0.15, 0.75);
    const mutationRate = parseNumberParam(s, 'mut', 0.0, 0.45);
    if (scene) out.scene = scene;
    if (tool) out.tool = tool;
    if (plantGrowth !== undefined) out.plantGrowth = plantGrowth;
    if (preyRepro !== undefined) out.preyRepro = preyRepro;
    if (predatorMetabolism !== undefined) out.predatorMetabolism = predatorMetabolism;
    if (mutationRate !== undefined) out.mutationRate = mutationRate;
    return out;
  },
  Viewport: EcosystemViewport,
  MetricsPanel: EcosystemMetricsPanel,
};
