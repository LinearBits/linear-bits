import { safeSession } from '@/lib/persistence/safeStorage';
import { readReducedMotion } from '@/lib/utils/useReducedMotion';
import { DIFFICULTIES } from '@/content/difficultyTint';
import type { Difficulty } from '@/content/types';
import type { MapCardFlowNode, MapGraph } from '@/domain/learn/mapTypes';
import {
  BOARD_SORTS,
  BOARD_STATUS_FACETS,
  DEFAULT_BOARD_SORT,
  EMPTY_FACETS,
  type BoardFacets,
  type BoardSort,
  type BoardStatusFacet,
} from './boardFacets';

export function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n));
}

export function scrollKey(scopeKey: string): string {
  return `cgb:scroll:${scopeKey}`;
}

export function facetsKey(scopeKey: string): string {
  return `cgb:facets:${scopeKey}`;
}

export interface SavedScroll {
  top: number;
  /** Discard the memo when the window changed size enough to reflow columns. */
  windowWidth: number;
}

/**
 * Facets outlive a trip into a problem and back — same session, same surface.
 * Field-by-field, so a persisted record from an older shape (missing or
 * unknown fields) loads cleanly.
 */
export function readSavedFacets(scopeKey: string): BoardFacets {
  const raw = safeSession.getItem(facetsKey(scopeKey));
  if (!raw) return EMPTY_FACETS;
  try {
    const saved = JSON.parse(raw) as Partial<BoardFacets>;
    return {
      status: BOARD_STATUS_FACETS.some((f) => f.id === saved.status)
        ? (saved.status as BoardStatusFacet)
        : 'all',
      difficulty: DIFFICULTIES.includes(saved.difficulty as Difficulty)
        ? (saved.difficulty as Difficulty)
        : null,
      sort: BOARD_SORTS.some((s) => s.id === saved.sort)
        ? (saved.sort as BoardSort)
        : DEFAULT_BOARD_SORT,
      saved: saved.saved === true,
      tag: typeof saved.tag === 'string' && saved.tag.trim() ? saved.tag : null,
    };
  } catch {
    return EMPTY_FACETS;
  }
}

/** Frames a jump waits for a virtualized row to mount before giving up. */
export const REVEAL_RETRY_FRAMES = 8;

export function findCard(board: HTMLElement, nodeId: string): HTMLButtonElement | null {
  return board.querySelector<HTMLButtonElement>(`[data-card-id="${CSS.escape(nodeId)}"]`);
}

export function focusCard(board: HTMLElement, el: HTMLElement): void {
  el.focus({ preventScroll: true });
  // Scroll the board directly — scrollIntoView's smooth animation gets
  // cancelled by the focus/keydown interplay in Chromium.
  const boardRect = board.getBoundingClientRect();
  const elRect = el.getBoundingClientRect();
  const target =
    board.scrollTop + (elRect.top - boardRect.top) - (board.clientHeight - elRect.height) / 2;
  board.scrollTo({
    top: Math.max(0, Math.round(target)),
    behavior: readReducedMotion() ? 'auto' : 'smooth',
  });
}

export interface BoardSection {
  id: string;
  title: string | null;
  index: number;
  /** Required-for-completion count from the topic label (0 when unlabelled). */
  count: number;
  completed?: number;
  progress?: number;
  cards: MapCardFlowNode[];
}

/** Walk the graph in author order: each label opens a section, cards fill it. */
export function deriveSections(graph: MapGraph): BoardSection[] {
  const sections: BoardSection[] = [];
  let current: BoardSection | null = null;
  for (const node of graph.nodes) {
    if (node.type === 'mapLabel') {
      current = {
        id: node.id.replace(/^map:label:/, ''),
        title: node.data.title,
        index: node.data.index,
        count: node.data.count,
        ...(node.data.completed !== undefined ? { completed: node.data.completed } : {}),
        ...(node.data.progress !== undefined ? { progress: node.data.progress } : {}),
        cards: [],
      };
      sections.push(current);
    } else {
      if (!current) {
        current = { id: '__board', title: null, index: 0, count: 0, cards: [] };
        sections.push(current);
      }
      current.cards.push(node);
    }
  }
  return sections;
}
