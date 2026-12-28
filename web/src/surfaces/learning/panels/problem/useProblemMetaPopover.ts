import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import { ALL_PATTERN_CARDS, patternsForTags } from '@/content/patterns';
import { normalizePatternLessonId } from '@/content/patternLessons';
import { getTag } from '@/content/tags';
import { useAnchoredPopover } from '@linearbits/shared/ui/useAnchoredPopover';
import { difficultyTone } from '@linearbits/design/ui/tone';

export interface PatternRef {
  id: string;
  label: string;
}

export interface ReferenceApproach {
  insight?: string | undefined;
  steps?: string | undefined;
}

const HOVER_CLOSE_MS = 160;

export function useProblemMetaPopover(preservePinnedOnOutside = false) {
  const panelId = useId();
  const triggerWrapRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const restoringFocusRef = useRef(false);
  const focusPanelOnOpenRef = useRef(false);
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = null;
  }, []);
  const close = useCallback(() => {
    clearCloseTimer();
    focusPanelOnOpenRef.current = false;
    setPinned(false);
    setOpen(false);
  }, [clearCloseTimer]);
  const openNow = useCallback(() => {
    if (restoringFocusRef.current) return;
    clearCloseTimer();
    setOpen(true);
  }, [clearCloseTimer]);
  const pin = useCallback(() => {
    clearCloseTimer();
    setPinned(true);
    setOpen(true);
  }, [clearCloseTimer]);
  const pinAndFocus = useCallback(() => {
    focusPanelOnOpenRef.current = true;
    pin();
  }, [pin]);
  const scheduleClose = useCallback(() => {
    if (pinned) return;
    clearCloseTimer();
    closeTimerRef.current = setTimeout(() => setOpen(false), HOVER_CLOSE_MS);
  }, [clearCloseTimer, pinned]);
  const { panelRef, pos, panelStyle } = useAnchoredPopover({
    open,
    onClose: () => {
      if (!preservePinnedOnOutside || !pinned) close();
    },
    align: 'left',
    anchorRef: triggerWrapRef,
    gap: 6,
  });
  useLayoutEffect(() => {
    if (!open || !pinned || !pos || !focusPanelOnOpenRef.current) return;
    const panel = panelRef.current;
    if (!panel) return;
    focusPanelOnOpenRef.current = false;
    panel.focus({ preventScroll: true });
  }, [open, pinned, pos, panelRef]);
  const onBlur = useCallback(
    (next: EventTarget | null) => {
      if (next instanceof Node && triggerWrapRef.current?.contains(next)) return;
      if (next instanceof Node && panelRef.current?.contains(next)) return;
      scheduleClose();
    },
    [panelRef, scheduleClose],
  );
  const onEscape = useCallback(
    (event: KeyboardEvent<HTMLElement>) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      close();
      const trigger = triggerWrapRef.current?.querySelector('button');
      if (trigger && document.activeElement !== trigger) {
        restoringFocusRef.current = true;
        trigger.focus({ preventScroll: true });
        restoringFocusRef.current = false;
      }
    },
    [close],
  );

  useEffect(() => () => clearCloseTimer(), [clearCloseTimer]);

  return {
    panelId,
    triggerWrapRef,
    panelRef,
    pos,
    panelStyle,
    open,
    pinned,
    openNow,
    pin,
    pinAndFocus,
    close,
    scheduleClose,
    onBlur,
    onEscape,
  };
}

const PATTERN_ID_BY_SLUG = Object.freeze(
  new Map(
    ALL_PATTERN_CARDS.flatMap((pattern) => {
      const slug = pattern.id.trim().toLowerCase();
      const titleSlug = pattern.title.trim().toLowerCase().replace(/\s+/g, '-');
      return [
        [slug, pattern.id],
        [titleSlug, pattern.id],
        [normalizePatternSlug(pattern.title), pattern.id],
      ];
    }),
  ),
);

const PATTERN_ALIAS_BY_SLUG: Readonly<Record<string, string>> = {
  'opposing-two-pointers': 'two-pointers',
};

function normalizePatternSlug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+/, '')
    .replace(/-+$/, '');
}

function resolvePatternId(raw: string | undefined, fallbackLabel: string | undefined): string {
  const candidate = raw?.trim() || fallbackLabel?.trim();
  if (!candidate) return '';
  const slug = normalizePatternSlug(candidate);
  return PATTERN_ID_BY_SLUG.get(slug) ?? PATTERN_ALIAS_BY_SLUG[slug] ?? candidate;
}

function dedupePatternRefs(raw: PatternRef[]): PatternRef[] {
  const seen = new Set<string>();
  return raw.filter((entry) => {
    const key = normalizePatternLessonId(entry.id) || normalizePatternSlug(entry.label);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Pattern refs for a catalog item — tag cards plus brief/inferred fallback. */
export function patternRefsForItem(
  item: { tags: readonly string[] },
  briefPattern?: string | null,
): PatternRef[] {
  const inferredPattern = item.tags.map(getTag).find((tag) => tag.kind === 'pattern')?.label;
  const cards = patternsForTags(item.tags);
  const refs: PatternRef[] = cards.map((pattern) => ({
    id: pattern.id,
    label: pattern.title,
  }));
  const fallbackPattern = inferredPattern ?? briefPattern ?? undefined;
  if (fallbackPattern) {
    const resolved = resolvePatternId(fallbackPattern, inferredPattern);
    refs.push({
      id: resolved,
      label: fallbackPattern,
    });
  }
  return dedupePatternRefs(refs);
}

const DIFFICULTY_CHIP_TONE = {
  good: 'success',
  warn: 'warning',
  bad: 'destructive',
  accent: 'accent',
  default: 'default',
  muted: 'default',
} as const;

type StatusTone = 'default' | 'success' | 'warning' | 'destructive' | 'accent';

export function difficultyChipTone(difficulty: string | undefined): StatusTone {
  const tone = difficultyTone(difficulty);
  return DIFFICULTY_CHIP_TONE[tone] ?? 'default';
}
