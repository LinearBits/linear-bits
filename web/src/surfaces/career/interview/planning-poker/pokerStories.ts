import {
  activateInsertedStory,
  MAX_STORIES,
  pokerId,
  withoutVoteMetadata,
  type PokerState,
  type PokerStory,
  type PokerStoryPriority,
} from './pokerModel';

interface ParsedStoryItem {
  title: string;
  priority?: PokerStoryPriority | undefined;
}

export function addStory(
  state: PokerState,
  title: string,
  priority?: PokerStoryPriority | undefined,
): PokerState {
  const clean = title.trim().slice(0, 160);
  if (!clean || state.stories.length >= MAX_STORIES) return state;
  const story: PokerStory = {
    id: pokerId(),
    title: clean,
    estimate: null,
    done: false,
    ...(priority ? { priority } : {}),
  };
  const stories = [...state.stories, story];
  // Auto-activate the first story so a fresh session has something to vote on.
  return state.activeStoryId
    ? { ...state, stories }
    : activateInsertedStory(state, stories, story.id);
}

/**
 * Split pasted text into clean story titles — one per non-empty line, with
 * common list markers (`-`, `*`, `•`, `1.`, `2)`) and checkboxes stripped.
 */
export function parseStoryLines(text: string): string[] {
  return parseStoryLinesWithMetadata(text).map((item) => item.title);
}

/**
 * Smart multi-format ticket parser (Jira, Linear, GitHub, markdown checklist).
 * Extracts clean titles and priority tags (P0, P1, P2, P3).
 */
export function parseStoryLinesWithMetadata(text: string): ParsedStoryItem[] {
  const items: ParsedStoryItem[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    let line = rawLine.trim();
    if (!line) continue;
    // Strip list markers
    line = line.replace(/^\s*(?:[-*•▪◦]|\d+[.)]|\[[ xX]?\])\s+/, '').trim();
    if (!line) continue;

    // Detect priority like [P0], (P1) anywhere, or a bare P0 / P1: at the start
    // or end of the line. A bare "P1" mid-sentence is part of the title.
    let priority: PokerStoryPriority | undefined;
    const priorityMatch =
      line.match(/[[(](P[0-3])[\])]/i) ??
      line.match(/^(P[0-3])(?::|\s|$)/i) ??
      line.match(/\s(P[0-3])$/i);
    if (priorityMatch) {
      priority = priorityMatch[1]!.toUpperCase() as PokerStoryPriority;
      // Cut the matched tag itself: `replace` with the text took its first
      // occurrence, so "Page for P0 outages P0" lost the mid-sentence P0.
      const at = priorityMatch.index ?? 0;
      line = `${line.slice(0, at)} ${line.slice(at + priorityMatch[0].length)}`.trim();
    }

    const clean = line.replace(/\s+/g, ' ').slice(0, 160).trim();
    if (clean) {
      items.push(priority ? { title: clean, priority } : { title: clean });
    }
  }
  return items;
}

/** Bulk-add stories (from a paste). Auto-activates the first if none is active. */
export function addStories(state: PokerState, titles: (string | ParsedStoryItem)[]): PokerState {
  const fresh: PokerStory[] = [];
  const room = MAX_STORIES - state.stories.length;
  for (const raw of titles) {
    if (fresh.length >= room) break;
    const title = typeof raw === 'string' ? raw : raw.title;
    const priority = typeof raw === 'object' ? raw.priority : undefined;
    const clean = title.trim().slice(0, 160);
    if (clean) {
      fresh.push({
        id: pokerId(),
        title: clean,
        estimate: null,
        done: false,
        ...(priority ? { priority } : {}),
      });
    }
  }
  if (!fresh.length) return state;
  const stories = [...state.stories, ...fresh];
  return state.activeStoryId
    ? { ...state, stories }
    : activateInsertedStory(state, stories, fresh[0]!.id);
}

export function setStoryPriority(
  state: PokerState,
  id: string,
  priority: PokerStoryPriority | undefined,
): PokerState {
  return {
    ...state,
    stories: state.stories.map((s) => {
      if (s.id !== id) return s;
      if (!priority) {
        const { priority: _drop, ...rest } = s;
        return rest;
      }
      return { ...s, priority };
    }),
  };
}

export function reorderStory(state: PokerState, id: string, direction: 'up' | 'down'): PokerState {
  const index = state.stories.findIndex((s) => s.id === id);
  if (index < 0) return state;
  const targetIndex = direction === 'up' ? index - 1 : index + 1;
  if (targetIndex < 0 || targetIndex >= state.stories.length) return state;
  const nextStories = [...state.stories];
  const [removed] = nextStories.splice(index, 1);
  nextStories.splice(targetIndex, 0, removed!);
  return { ...state, stories: nextStories };
}

export function duplicateStory(state: PokerState, id: string): PokerState {
  const source = state.stories.find((s) => s.id === id);
  if (!source || state.stories.length >= MAX_STORIES) return state;
  const copy: PokerStory = {
    ...source,
    id: pokerId(),
    title: `${source.title} (Copy)`,
    estimate: null,
    done: false,
  };
  const index = state.stories.findIndex((s) => s.id === id);
  const nextStories = [...state.stories];
  nextStories.splice(index + 1, 0, copy);
  return { ...state, stories: nextStories };
}

/** Attach/replace a story's notes (description / acceptance criteria). */
export function setStoryNotes(state: PokerState, id: string, notes: string): PokerState {
  const clean = notes.slice(0, 2000);
  const trimmed = clean.trim();
  return {
    ...state,
    stories: state.stories.map((s) => {
      if (s.id !== id) return s;
      if (!trimmed) {
        const { notes: _drop, ...rest } = s;
        return rest;
      }
      return { ...s, notes: clean };
    }),
  };
}

export function removeStory(state: PokerState, id: string): PokerState {
  const removedIndex = state.stories.findIndex((story) => story.id === id);
  const stories = state.stories.filter((s) => s.id !== id);
  let activeStoryId = state.activeStoryId;
  if (state.activeStoryId === id) {
    const start = stories.length ? Math.max(0, removedIndex) % stories.length : 0;
    activeStoryId = null;
    for (let offset = 0; offset < stories.length; offset += 1) {
      const candidate = stories[(start + offset) % stories.length];
      if (candidate && !candidate.done) {
        activeStoryId = candidate.id;
        break;
      }
    }
    activeStoryId ??= stories[start]?.id ?? null;
  }
  const cleared = activeStoryId !== state.activeStoryId;
  return {
    ...(cleared ? withoutVoteMetadata(state) : state),
    stories,
    activeStoryId,
    ...(cleared
      ? {
          round: state.round + 1,
          phase: 'voting',
          votes: {},
          votedIds: [],
          timerEndsAt: null,
          revealAt: null,
        }
      : {}),
  };
}

export function renameStory(state: PokerState, id: string, title: string): PokerState {
  const clean = title.trim().slice(0, 160);
  return {
    ...state,
    stories: state.stories.map((s) => (s.id === id ? { ...s, title: clean || s.title } : s)),
  };
}

export function setActiveStory(state: PokerState, id: string | null): PokerState {
  if (id === state.activeStoryId) return state;
  return {
    ...withoutVoteMetadata(state),
    activeStoryId: id,
    round: state.round + 1,
    phase: 'voting',
    votes: {},
    votedIds: [],
    timerEndsAt: null,
    revealAt: null,
  };
}

export function setEstimate(state: PokerState, id: string, estimate: string | null): PokerState {
  return {
    ...state,
    stories: state.stories.map((s) =>
      s.id === id ? { ...s, estimate, done: estimate != null } : s,
    ),
  };
}

/** Accept an estimate only for the reveal that produced it. */
export function acceptRevealedEstimate(state: PokerState, estimate: string): PokerState {
  if (!state.activeStoryId || state.phase !== 'revealed') return state;
  return setEstimate(state, state.activeStoryId, estimate);
}

/** Save the active estimate and advance in one host commit so peers never see an intermediate round. */
export function acceptEstimateAndAdvance(
  state: PokerState,
  estimate: string,
  nextStoryId: string,
): PokerState {
  const activeStoryId = state.activeStoryId;
  if (!activeStoryId || state.phase !== 'revealed') return state;
  const estimated = acceptRevealedEstimate(state, estimate);
  const canAdvance = estimated.stories.some(
    (story) => story.id === nextStoryId && story.id !== activeStoryId && !story.done,
  );
  return canAdvance ? setActiveStory(estimated, nextStoryId) : estimated;
}
