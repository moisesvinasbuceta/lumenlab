import type { LabDefinition, LabId } from './types';
import { ecosystemLab } from '../labs/ecosystem/definition';
import { globeLab } from '../labs/globe/definition';
import { wavesLab } from '../labs/waves/definition';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyLabDefinition = LabDefinition<any, any>;

export const LABS: readonly AnyLabDefinition[] = [wavesLab, ecosystemLab, globeLab];

export const LAB_MAP: Record<LabId, AnyLabDefinition> = {
  waves: wavesLab,
  ecosystem: ecosystemLab,
  globe: globeLab,
};

export function getLabById(id: LabId): AnyLabDefinition {
  return LAB_MAP[id];
}
