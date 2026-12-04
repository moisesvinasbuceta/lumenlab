import { lazy } from 'react';
import { parseBooleanParam, parseEnumParam, parseNumberParam } from '../../core/math';
import type { LabDefinition } from '../../core/types';
import {
  WAVES_DEFAULT_PARAMS,
  type WaveSceneId,
  type WaveTool,
  type WavesMetrics,
  type WavesParams,
} from './engine';
import { WavesMetricsPanel } from './WavesMetrics';

const WavesViewport = lazy(() => import('./WavesViewport'));

const SCENES: readonly WaveSceneId[] = ['interference', 'double-slit', 'doppler', 'cavity'];
const TOOLS: readonly WaveTool[] = ['pulse', 'wall', 'erase', 'probe'];

export const wavesLab: LabDefinition<WavesParams, WavesMetrics> = {
  id: 'waves',
  indexLabel: 'LAB 01',
  category: 'Física · Ondas 2D',
  title: 'Ondas e Interferencia',
  shortTitle: 'Ondas 2D',
  tagline:
    'Resuelve la ecuación de onda en tiempo real: experimenta con doble rendija, barreras reflectantes, efecto Doppler y síntesis sonora.',
  accentColor: '#38BDF8',
  interactionHint: 'Haz clic para generar pulsos, dibuja paredes o arrastra la SONDA amarilla',
  defaultParams: WAVES_DEFAULT_PARAMS,
  controls: [
    {
      type: 'segmented',
      key: 'tool',
      label: 'Herramienta del cursor',
      options: [
        { value: 'pulse', label: 'Pulso' },
        { value: 'wall', label: 'Barrera' },
        { value: 'erase', label: 'Borrar' },
        { value: 'probe', label: 'Sonda' },
      ],
      hint: 'También puedes arrastrar directamente la sonda amarilla en cualquier modo.',
    },
    {
      type: 'range',
      key: 'frequency',
      label: 'Frecuencia de emisión',
      min: 1.0,
      max: 6.5,
      step: 0.1,
      unit: 'Hz',
    },
    {
      type: 'range',
      key: 'waveSpeed',
      label: 'Velocidad de propagación (c)',
      min: 0.2,
      max: 0.6,
      step: 0.02,
      format: (v) => v.toFixed(2),
    },
    {
      type: 'range',
      key: 'damping',
      label: 'Conservación de energía',
      min: 0.975,
      max: 0.999,
      step: 0.001,
      format: (v) => `${(v * 100).toFixed(1)}%`,
    },
    {
      type: 'range',
      key: 'amplitude',
      label: 'Amplitud de fuente',
      min: 0.3,
      max: 1.6,
      step: 0.05,
      format: (v) => `${v.toFixed(2)}x`,
    },
    {
      type: 'toggle',
      key: 'audioEnabled',
      label: 'Sonificación Web Audio',
      hint: 'Escucha en tiempo real la intensidad medida en la sonda virtual.',
    },
  ],
  actions: [
    { id: 'pulse-center', label: 'Pulso central', command: 'pulse-center' },
    { id: 'clear-walls', label: 'Quitar barreras', command: 'clear-walls' },
  ],
  presets: [
    {
      id: 'double-slit',
      title: 'Experimento de la doble rendija',
      badge: 'Difracción',
      description:
        'Un frente de onda atraviesa dos aberturas estrechas y crea un patrón estable de franjas brillantes y oscuras.',
      observe:
        'Mueve la sonda verticalmente a la derecha de la barrera y observa cómo cae la amplitud en los nodos.',
      params: {
        scene: 'double-slit',
        frequency: 3.4,
        waveSpeed: 0.44,
        damping: 0.996,
        amplitude: 1.05,
      },
    },
    {
      id: 'interference',
      title: 'Interferencia de dos fuentes',
      badge: 'Superposición',
      description:
        'Dos emisores coherentes en fase generan líneas hiperbólicas donde las ondas se refuerzan o se cancelan.',
      observe:
        'Sube la frecuencia a 5.0 Hz para multiplicar el número de franjas de interferencia.',
      params: {
        scene: 'interference',
        frequency: 3.0,
        waveSpeed: 0.44,
        damping: 0.995,
        amplitude: 0.95,
      },
    },
    {
      id: 'doppler',
      title: 'Efecto Doppler en movimiento',
      badge: 'Relatividad clásica',
      description:
        'Una fuente en desplazamiento comprime los frentes de onda por delante y los estira por detrás.',
      observe:
        'Coloca la sonda en el centro del recorrido y compara la densidad de crestas al acercarse y alejarse.',
      params: {
        scene: 'doppler',
        frequency: 3.6,
        waveSpeed: 0.34,
        damping: 0.994,
        amplitude: 1.0,
      },
    },
    {
      id: 'cavity',
      title: 'Cavidad resonante',
      badge: 'Ondas estacionarias',
      description:
        'Las paredes rígidas reflejan la onda una y otra vez hasta formar modos geométricos estacionarios.',
      observe:
        'Ajusta lentamente la frecuencia y descubre patrones simétricos estables dentro del recinto.',
      params: {
        scene: 'cavity',
        frequency: 2.8,
        waveSpeed: 0.42,
        damping: 0.997,
        amplitude: 0.85,
      },
    },
  ],
  serializeParams: (p) => ({
    scene: p.scene,
    f: p.frequency.toFixed(1),
    c: p.waveSpeed.toFixed(2),
    d: p.damping.toFixed(3),
    a: p.amplitude.toFixed(2),
  }),
  parseParams: (s) => {
    const out: Partial<WavesParams> = {};
    const scene = parseEnumParam(s, 'scene', SCENES);
    const tool = parseEnumParam(s, 'tool', TOOLS);
    const frequency = parseNumberParam(s, 'f', 1.0, 6.5);
    const waveSpeed = parseNumberParam(s, 'c', 0.2, 0.6);
    const damping = parseNumberParam(s, 'd', 0.975, 0.999);
    const amplitude = parseNumberParam(s, 'a', 0.3, 1.6);
    const audioEnabled = parseBooleanParam(s, 'audio');
    if (scene) out.scene = scene;
    if (tool) out.tool = tool;
    if (frequency !== undefined) out.frequency = frequency;
    if (waveSpeed !== undefined) out.waveSpeed = waveSpeed;
    if (damping !== undefined) out.damping = damping;
    if (amplitude !== undefined) out.amplitude = amplitude;
    if (audioEnabled !== undefined) out.audioEnabled = audioEnabled;
    return out;
  },
  Viewport: WavesViewport,
  MetricsPanel: WavesMetricsPanel,
};
