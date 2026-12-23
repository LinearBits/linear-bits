import { FREE_RESOURCES_MEDIA } from './freeResourcesMedia';
import {
  type FreeResource,
  type FreeResourceSource,
  RESOURCE_LANES,
  type ResourceLaneId,
} from './freeResourcesTypes';
import { FREE_RESOURCES_VISUAL } from './freeResourcesVisual';

export { type FreeResource, type FreeResourceSource, RESOURCE_LANES, type ResourceLaneId };

export const FREE_RESOURCES: readonly FreeResource[] = [
  ...FREE_RESOURCES_VISUAL,
  ...FREE_RESOURCES_MEDIA,
];

const laneLabel = new Map(RESOURCE_LANES.map((lane) => [lane.id, lane.label]));

export function isGithubResource(item: FreeResource): boolean {
  if (item.source?.forge === 'github') return true;
  try {
    return new URL(item.url).hostname === 'github.com';
  } catch {
    return false;
  }
}

export function filterFreeResources(
  query: string,
  lane: ResourceLaneId | 'all',
  githubOnly: boolean,
  items: readonly FreeResource[] = FREE_RESOURCES,
): FreeResource[] {
  const q = query.trim().toLowerCase();
  return items.filter((item) => {
    if (lane !== 'all' && item.lane !== lane) return false;
    if (githubOnly && !isGithubResource(item)) return false;
    if (!q) return true;
    const haystack = [
      item.name,
      item.summary,
      item.license,
      item.url,
      item.source?.url ?? '',
      laneLabel.get(item.lane) ?? '',
    ]
      .join('\n')
      .toLowerCase();
    return haystack.includes(q);
  });
}
