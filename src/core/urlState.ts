import type { LabId } from './types';

export type RouteState = {
  labId: LabId | null;
  embed: boolean;
  search: URLSearchParams;
};

const VALID_LAB_IDS: readonly LabId[] = ['waves', 'ecosystem', 'globe', 'tides'];

export function isLabId(value: string | null): value is LabId {
  return value !== null && VALID_LAB_IDS.includes(value as LabId);
}

export function readRouteFromLocation(loc: Pick<Location, 'search'>): RouteState {
  const search = new URLSearchParams(loc.search);
  const rawLab = search.get('lab');
  const labId = isLabId(rawLab) ? rawLab : null;
  const embed = search.get('embed') === '1';
  return { labId, embed, search };
}

export function buildLabUrl(
  originAndPath: string,
  labId: LabId,
  serializedParams: Record<string, string>,
  options?: { embed?: boolean },
): string {
  const query = new URLSearchParams();
  query.set('lab', labId);
  if (options?.embed) {
    query.set('embed', '1');
  }
  for (const [key, value] of Object.entries(serializedParams)) {
    query.set(key, value);
  }
  return `${originAndPath}?${query.toString()}`;
}

export function buildEmbedSnippet(embedUrl: string, title: string, height = 560): string {
  const safeTitle = title.replace(/"/g, '&quot;');
  return `<iframe src="${embedUrl}" title="LumenLab — ${safeTitle}" width="100%" height="${height}" style="border:1px solid rgba(255,255,255,0.12);border-radius:12px;overflow:hidden;" loading="lazy" allow="autoplay"></iframe>`;
}
