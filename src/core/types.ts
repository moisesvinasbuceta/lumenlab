import type { ComponentType, LazyExoticComponent } from 'react';

export type LabId = 'waves' | 'ecosystem' | 'globe' | 'tides';

export type ControlOption = {
  value: string;
  label: string;
};

export type RangeControlSchema<TParams> = {
  type: 'range';
  key: keyof TParams & string;
  label: string;
  min: number;
  max: number;
  step: number;
  unit?: string;
  format?: (value: number) => string;
  hint?: string;
};

export type ToggleControlSchema<TParams> = {
  type: 'toggle';
  key: keyof TParams & string;
  label: string;
  hint?: string;
};

export type SegmentedControlSchema<TParams> = {
  type: 'segmented';
  key: keyof TParams & string;
  label: string;
  options: ControlOption[];
  hint?: string;
};

export type ControlSchema<TParams> =
  | RangeControlSchema<TParams>
  | ToggleControlSchema<TParams>
  | SegmentedControlSchema<TParams>;

export type LabPreset<TParams> = {
  id: string;
  title: string;
  badge: string;
  description: string;
  observe: string;
  params: Partial<TParams>;
  sceneCommand?: string;
};

export type LabAction = {
  id: string;
  label: string;
  command: string;
  emphasis?: boolean;
};

export type LabCommand = {
  name: string;
  payload?: unknown;
  nonce: number;
};

export type LabViewportProps<TParams, TMetrics> = {
  params: TParams;
  running: boolean;
  speed: number;
  embed: boolean;
  command: LabCommand | null;
  onParamsChange: (patch: Partial<TParams>) => void;
  onMetrics: (metrics: TMetrics) => void;
};

export type LabMetricsProps<TParams, TMetrics> = {
  params: TParams;
  metrics: TMetrics | null;
  onCommand: (name: string, payload?: unknown) => void;
};

export type LabDefinition<
  TParams extends Record<string, unknown> = Record<string, unknown>,
  TMetrics = unknown,
> = {
  id: LabId;
  indexLabel: string;
  category: string;
  title: string;
  shortTitle: string;
  tagline: string;
  accentColor: string;
  interactionHint: string;
  defaultParams: TParams;
  controls: ControlSchema<TParams>[];
  actions?: LabAction[];
  presets: LabPreset<TParams>[];
  serializeParams: (params: TParams) => Record<string, string>;
  parseParams: (search: URLSearchParams) => Partial<TParams>;
  Viewport: LazyExoticComponent<ComponentType<LabViewportProps<TParams, TMetrics>>>;
  MetricsPanel: ComponentType<LabMetricsProps<TParams, TMetrics>>;
};
