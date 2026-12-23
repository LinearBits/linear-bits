/**
 * Session Toolkit tools as board cards (`kind: 'tool'`, `meta.tool`). A card
 * renders the tool itself inside the toolkit store, so the card, the Tools
 * view and the pinned HUD are one state. Tools now open as rail pins; cards
 * on older boards are moved onto the rail.
 */
import { useCallback, useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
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

const EMPTY_TOOLS: ReadonlySet<string> = new Set<string>([]);

interface ToolCardsStore {
  onBoard: ReadonlySet<string>;
  advertised: AdvertisedToolkitSession | null;
  listeners: Set<() => void>;
}

const TOOL_CARDS_TOKEN = createRuntimeToken<ToolCardsStore>('career/idea-tool-cards');

function storeOf(runtime: AppRuntime): ToolCardsStore {
  return runtime.get(TOOL_CARDS_TOKEN, (rt) => {
    const store: ToolCardsStore = { onBoard: EMPTY_TOOLS, advertised: null, listeners: new Set() };
    rt.onAccountReset(() => {
      store.onBoard = EMPTY_TOOLS;
      store.advertised = null;
      for (const listener of store.listeners) listener();
    });
    return store;
  });
}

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

export function setToolsOnBoard(
  notes: readonly Pick<IdeaNote, 'kind' | 'meta'>[],
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const store = storeOf(runtime);
  const next = new Set(
    notes.filter((note) => note.kind === 'tool').map((note) => toolCardOf(note).id),
  );
  const nextAd = advertisedOn(notes);
  const sameTools =
    next.size === store.onBoard.size && [...next].every((id) => store.onBoard.has(id));
  const sameAd = nextAd?.code === store.advertised?.code && nextAd?.by === store.advertised?.by;
  if (sameTools && sameAd) return;
  if (!sameTools) store.onBoard = next;
  if (!sameAd) store.advertised = nextAd;
  for (const listener of store.listeners) listener();
}

export function hasToolCard(tool: string, runtime: AppRuntime = currentAppRuntime()): boolean {
  return storeOf(runtime).onBoard.has(tool);
}

/** The tools with a card on the board (re-renders when that changes). */
export function useToolsOnBoard(): ReadonlySet<string> {
  const runtime = useAppRuntime();
  const subscribe = useCallback(
    (listener: () => void) => {
      const { listeners } = storeOf(runtime);
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    [runtime],
  );
  const read = useCallback(() => storeOf(runtime).onBoard, [runtime]);
  return useSyncExternalStore(subscribe, read, () => EMPTY_TOOLS);
}

/** The live toolkit session a card on this board advertises, if any. */
export function useAdvertisedToolkitSession(): AdvertisedToolkitSession | null {
  const runtime = useAppRuntime();
  const subscribe = useCallback(
    (listener: () => void) => {
      const { listeners } = storeOf(runtime);
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    [runtime],
  );
  const read = useCallback(() => storeOf(runtime).advertised, [runtime]);
  return useSyncExternalStore(subscribe, read, () => null);
}
