import { hasOwn } from '@/lib/runtime/hasOwn';
import { BROWSE_TRACK_ALIASES } from '@/lib/_generated/catalogBoot';

export function canonicalBrowseTrackId(id: string): string {
  return hasOwn(BROWSE_TRACK_ALIASES, id) ? (BROWSE_TRACK_ALIASES[id] ?? id) : id;
}
