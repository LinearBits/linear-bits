import type { BrowseTrack } from '@/content/taxonomy';
import type { NavGroup, NavItem } from './navItems';

/**
 * Tracks categorized by their learning domain.
 * Coding-interview tracks stay under Interview prep. Course packs name their
 * own section and other content tracks join Courses.
 */
const TRACK_DOMAIN_MAP: Record<string, SidebarTrackSectionId> = {
  'data-structures': 'prep',
  algorithms: 'prep',
  design: 'prep',
};

type SidebarTrackSectionId = 'prep' | 'languages' | 'mathematics' | 'courses';

export interface SidebarTrackSection {
  /** A built-in section ID, or `pack-<slug>-<hash>` for a section a pack names. */
  id: string;
  label: string;
  tracks: BrowseTrack[];
}

const TRACK_SECTION_LABEL: Record<SidebarTrackSectionId, string> = {
  prep: 'Interview prep',
  languages: 'Programming languages',
  mathematics: 'Mathematics',
  courses: 'Courses',
};

const BUILT_IN_SECTION_ORDER: readonly SidebarTrackSectionId[] = [
  'prep',
  'languages',
  'mathematics',
];

/** FNV-1a: a short, stable suffix that keeps "C++" and "C#" in separate sections. */
function labelHash(key: string): string {
  let hash = 0x811c9dc5;
  for (const char of key) {
    hash ^= char.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(36);
}

/** Sections are keyed by their normalized label; the ID only has to be DOM-safe and stable. */
function packSectionId(key: string): string {
  const builtIn = (Object.keys(TRACK_SECTION_LABEL) as SidebarTrackSectionId[]).find(
    (id) => id === key || TRACK_SECTION_LABEL[id].toLowerCase() === key,
  );
  if (builtIn) return builtIn;
  const slug = key.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `pack-${slug ? `${slug}-` : ''}${labelHash(key)}`;
}

/**
 * Splits content tracks into distinct learning disciplines, preserving track order.
 * `packSections` maps a pack's track ID to the section label the pack declared;
 * pack-named sections sit after the built-in ones and before Courses.
 */
export function splitTrackSections(
  tracks: readonly BrowseTrack[],
  packSections: ReadonlyMap<string, string> = new Map(),
): SidebarTrackSection[] {
  const sections = new Map<string, SidebarTrackSection>(
    [...BUILT_IN_SECTION_ORDER, 'courses' as const].map((id) => [
      id,
      { id, label: TRACK_SECTION_LABEL[id], tracks: [] },
    ]),
  );
  const packOrder: string[] = [];

  for (const track of tracks) {
    const packLabel = TRACK_DOMAIN_MAP[track.id] ? undefined : packSections.get(track.id)?.trim();
    const id =
      TRACK_DOMAIN_MAP[track.id] ??
      (packLabel ? packSectionId(packLabel.toLowerCase()) : 'courses');
    let section = sections.get(id);
    if (!section) {
      section = { id, label: packLabel ?? id, tracks: [] };
      sections.set(id, section);
      packOrder.push(id);
    }
    section.tracks.push(track);
  }

  return [...BUILT_IN_SECTION_ORDER, ...packOrder, 'courses']
    .map((id) => sections.get(id))
    .filter((section): section is SidebarTrackSection => !!section && section.tracks.length > 0);
}

type SidebarToolSectionId = 'study' | 'explore';

export interface SidebarToolSection {
  id: SidebarToolSectionId;
  label: string;
  items: NavItem[];
}

/**
 * Registry groups the sidebar lists as tool sections. The header carries the
 * primary pills and the account menu carries Account; Interviews hang off the
 * My pill's caret. What is left — the recall tools and the reference shelves —
 * has no other home on a sidebar route, so the sidebar owns it.
 */
const TOOL_SOURCE_GROUPS: ReadonlySet<NavGroup['id']> = new Set<NavGroup['id']>([
  'practice',
  'knowledge',
]);

/** Study tools listed on the sidebar rail. */
const STUDY_TOOL_IDS: ReadonlySet<string> = new Set<string>([]);

const TOOL_SECTION_LABEL: Record<SidebarToolSectionId, string> = {
  study: 'Study tools',
  explore: 'Explore',
};

/** Items already pinned in `TechPrepRail`'s top core block. */
const RAIL_PINNED_TOOL_IDS: ReadonlySet<string> = new Set<string>(['tech']);

/**
 * Regroups the registry's practice + knowledge destinations into the sidebar's
 * two tool sections. Anything not named a study tool falls into Explore, so a
 * newly gated destination appears without a sidebar edit.
 */
export function buildToolSections(groups: readonly NavGroup[]): SidebarToolSection[] {
  const study: NavItem[] = [];
  const explore: NavItem[] = [];
  for (const group of groups) {
    if (!TOOL_SOURCE_GROUPS.has(group.id)) continue;
    for (const item of group.items) {
      if (RAIL_PINNED_TOOL_IDS.has(item.id)) continue;
      (STUDY_TOOL_IDS.has(item.id) ? study : explore).push(item);
    }
  }
  return (
    [
      { id: 'study', label: TOOL_SECTION_LABEL.study, items: study },
      { id: 'explore', label: TOOL_SECTION_LABEL.explore, items: explore },
    ] satisfies SidebarToolSection[]
  ).filter((section) => section.items.length > 0);
}
