import { CheckIcon, CopyIcon, ScrollTextIcon } from 'lucide-react';
import { useCopyFeedback } from '@/hooks/useCopyFeedback';
import { Tooltip } from '@linearbits/design/components';
import { patternsForTags } from '../../../../content/patterns';
import {
  useCanvasActionsOptional,
  useCanvasStatic,
  Chip,
  EmptyState,
} from '@/surfaces/collaboration/canvas';
import { copyCheatSheet } from './generateCheatSheet';
import { getPatternLesson, normalizePatternLessonId } from '@/content/patternLessons';

/** #66 Cheat sheet: terse one-liners for the problem's patterns. */
export function CheatPanelBody() {
  const { item } = useCanvasStatic();
  const actions = useCanvasActionsOptional();
  const canOpen = !!actions?.openPatternLesson;
  const cards = patternsForTags(item.tags);
  const { copied, markCopied } = useCopyFeedback(1600);

  const onCopy = async () => {
    const ok = await copyCheatSheet({
      title: item.title,
      tags: item.tags,
      pattern: item.tags[0],
    });
    if (ok) markCopied();
  };

  if (cards.length === 0) {
    return (
      <EmptyState
        icon={<ScrollTextIcon className="h-5 w-5" />}
        title="No cheat sheet"
        hint="This problem's tags have no pattern card yet."
      />
    );
  }
  return (
    <div className="reference-panel reference-panel--cheat cheat-panel ws-scroll nowheel flex min-h-0 flex-1 flex-col overflow-y-auto">
      <div className="cheat-panel__head flex items-center justify-between gap-2">
        <div>
          <span>quick reference</span>
          <strong className="block">{item.title}</strong>
        </div>
        <button
          tabIndex={0}
          type="button"
          onClick={() => void onCopy()}
          className="inline-flex shrink-0 items-center gap-1 rounded-md border border-edge px-2 py-1 text-[length:var(--fs-2xs)] font-medium text-ink2 transition hover:border-accent hover:text-ink"
        >
          {copied ? <CheckIcon className="h-3 w-3 text-good" /> : <CopyIcon className="h-3 w-3" />}
          {copied ? 'Copied' : 'Copy cheat sheet'}
        </button>
      </div>
      {cards.map((c) => (
        <article key={c.id} className="cheat-card">
          <div className="cheat-card__header">
            <h3>{c.title}</h3>
            <div className="flex items-center gap-1.5">
              {/* Broad cards (arrays, strings, design…) have no lesson package to open. */}
              {getPatternLesson(c.id) ? (
                <Tooltip label={canOpen ? `Open ${c.title} lesson` : undefined}>
                  <button
                    tabIndex={!canOpen ? -1 : 0}
                    type="button"
                    onClick={(event) => {
                      if (!canOpen) {
                        event.preventDefault();
                        return;
                      }
                      event.stopPropagation();
                      actions?.openPatternLesson?.(normalizePatternLessonId(c.id));
                    }}
                    className={`inline-flex items-center rounded-full border border-edge/80 bg-panel2 px-2 py-0.5 text-[length:var(--fs-2xs)] text-ink transition-colors ${
                      canOpen
                        ? 'hover:border-accent hover:bg-accentbg'
                        : 'cursor-default opacity-60'
                    }`}
                    disabled={!canOpen}
                    aria-label={`Open ${c.title} lesson`}
                  >
                    Lesson
                  </button>
                </Tooltip>
              ) : null}
              <Chip mono>{c.complexity.split('|')[0]?.trim() ?? ''}</Chip>
            </div>
          </div>
          <p className="cheat-card__idea">{c.idea}</p>
          <div className="cheat-card__signal">
            <span>Use when</span>
            <p>{c.whenToUse}</p>
          </div>
        </article>
      ))}
    </div>
  );
}
