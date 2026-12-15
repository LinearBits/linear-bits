/**
 * Session Toolkit tools as board cards (`kind: 'tool'`, `meta.tool`). A card
 * renders the tool itself inside the toolkit store, so the card, the Tools
 * view and the pinned HUD are one state. Tools now open as rail pins; cards
 * on older boards are moved onto the rail.
 */
import { useSyncExternalStore } from 'react';
import { BOARD_TOOLS, toolkitTool, type ToolkitToolConfig } from '../toolkit/toolkitCatalog';
import type { IdeaNote, IdeaNotePreset } from './ideaBoardDocument';
import { isToolkitRoomCode } from './railSnapshot';

/** The tool a card hosts (Live Polls when the meta is missing or not a board tool). */
export function toolCardOf(note: Pick<IdeaNote, 'meta'>): ToolkitToolConfig {
  const tool = toolkitTool(note.meta.tool);
  return tool?.card ? tool : toolkitTool('polls')!;
}

export function toolCardPreset(tool: ToolkitToolConfig): IdeaNotePreset {
  const card = tool.card ?? { width: 480, height: 520, color: 'sky' as const };
  return {
    kind: 'tool',
    title: tool.title,
    color: card.color,
    meta: { tool: tool.id },
    width: card.width,
    height: card.height,
  };
}

export { BOARD_TOOLS };

// Which tools have a card on the board now, so "open the timer" can go to the
// card instead of switching to the Tools view — and the live toolkit session
// a card advertises, so people on the board can be brought into it.
let onBoard: ReadonlySet<string> = new Set();
let advertised: AdvertisedToolkitSession | null = null;
const listeners = new Set<() => void>();

/** A live toolkit session a tool card on this board points at. */
export interface AdvertisedToolkitSession {
  code: string;
  /** The board-room id of whoever put it up ('' when unknown). */
  by: string;
}

function advertisedOn(
  notes: readonly Pick<IdeaNote, 'kind' | 'meta'>[],
): AdvertisedToolkitSession | null {
  for (const note of notes) {
    if (
      note.kind !== 'tool' ||
      typeof note.meta.session !== 'string' ||
      !isToolkitRoomCode(note.meta.session)
    )
      continue;
    return {
      code: note.meta.session,
      by: typeof note.meta.sessionBy === 'string' ? note.meta.sessionBy.slice(0, 120) : '',
    };
  }
  return null;
}

export function setToolsOnBoard(notes: readonly Pick<IdeaNote, 'kind' | 'meta'>[]): void {
  const next = new Set(
    notes.filter((note) => note.kind === 'tool').map((note) => toolCardOf(note).id),
  );
  const nextAd = advertisedOn(notes);
  const sameTools = next.size === onBoard.size && [...next].every((id) => onBoard.has(id));
  const sameAd = nextAd?.code === advertised?.code && nextAd?.by === advertised?.by;
  if (sameTools && sameAd) return;
  if (!sameTools) onBoard = next;
  if (!sameAd) advertised = nextAd;
  for (const listener of listeners) listener();
}

export function hasToolCard(tool: string): boolean {
  return onBoard.has(tool);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const snapshot = () => onBoard;
const advertisedSnapshot = () => advertised;

/** The tools with a card on the board (re-renders when that changes). */
export function useToolsOnBoard(): ReadonlySet<string> {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

/** The live toolkit session a card on this board advertises, if any. */
export function useAdvertisedToolkitSession(): AdvertisedToolkitSession | null {
  return useSyncExternalStore(subscribe, advertisedSnapshot, advertisedSnapshot);
}
