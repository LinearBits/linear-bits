export type ResourceLaneId =
  'ideas' | 'script' | 'record' | 'edit' | 'images' | 'footage' | 'sound' | 'post';

export const RESOURCE_LANES: readonly { id: ResourceLaneId; label: string }[] = [
  { id: 'ideas', label: 'Ideas' },
  { id: 'script', label: 'Script' },
  { id: 'record', label: 'Record' },
  { id: 'edit', label: 'Edit' },
  { id: 'images', label: 'Images' },
  { id: 'footage', label: 'Footage' },
  { id: 'sound', label: 'Sound' },
  { id: 'post', label: 'Post' },
];

export interface FreeResourceSource {
  url: string;
  forge: 'github' | 'gitlab' | 'other';
}

export interface FreeResource {
  id: string;
  name: string;
  url: string;
  lane: ResourceLaneId;
  /** What the site gives you, and what stays paid. */
  summary: string;
  /** How the free assets may be used. Confirm the live terms before you publish. */
  license: string;
  source?: FreeResourceSource;
  /** Archived links leave the shelves and stay readable under Archived. */
  archived?: boolean;
  archivedAt?: string;
}
