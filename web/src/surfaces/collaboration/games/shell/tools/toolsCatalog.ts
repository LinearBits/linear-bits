/**
 * Registry of collaborative tools. A tools room is any room whose shared state
 * carries `RoomState.tool = <id>`. Add a tool here, render it in `ToolStage`,
 * and give it strings under `ArcadeStrings.<key>`. Names/taglines live in the
 * locale files so the catalog stays language-agnostic.
 */
export type ToolId = 'shared-timer';

export interface ToolDef {
  id: ToolId;
  accent: string;
  /** Recommended minimum team size (informational only — solo is allowed). */
  minTeam: number;
}

export const TOOLS: ToolDef[] = [{ id: 'shared-timer', accent: '#f59e0b', minTeam: 1 }];

/**
 * Team tools that live elsewhere on the platform: the gallery shows them beside
 * the room tools and links out. Planning Poker is the interview board's
 * (`surfaces/career/interview/planning-poker`), opened with `?tool=poker`.
 */
export interface LinkedToolDef {
  id: 'planning-poker';
  accent: string;
  minTeam: number;
}

export const LINKED_TOOLS: LinkedToolDef[] = [
  { id: 'planning-poker', accent: '#0891b2', minTeam: 2 },
];

/** Roadmap tools shown as disabled cards in the gallery (intentional stubs). */
export interface RoadmapTool {
  id: string;
  accent: string;
  nameKey: 'retroName';
  taglineKey: 'retroTagline';
}

export const ROADMAP_TOOLS: RoadmapTool[] = [
  { id: 'retro-board', accent: '#a855f7', nameKey: 'retroName', taglineKey: 'retroTagline' },
];

export function getTool(id: string | null | undefined): ToolDef | null {
  return TOOLS.find((t) => t.id === id) ?? null;
}

export function isToolId(id: string | null | undefined): id is ToolId {
  return TOOLS.some((t) => t.id === id);
}
