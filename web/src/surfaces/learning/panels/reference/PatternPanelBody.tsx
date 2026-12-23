import { useState } from 'react';
import {
  ArrowUpRightIcon,
  BrainIcon,
  GraduationCapIcon,
  RouteIcon,
  SparklesIcon,
} from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { getPatternLesson, normalizePatternLessonId } from '@/content/patternLessons';
import { patternsForTags } from '@/content/patterns';
import {
  useCanvasActionsOptional,
  useCanvasStatic,
  EmptyState,
} from '@/surfaces/collaboration/canvas';
import { MiniTabs } from '@/components/shared/nodeui';
import { useReferenceGating } from '@/surfaces/learning/learn/studio/visibility/useInterviewVisibility';
import { CheatPanelBody } from './CheatPanelBody';
import { EditorialPanelBody } from './EditorialPanelBody';
import { HintsPanelBody } from './HintsPanelBody';
import { SimilarPanelBody } from './SimilarPanelBody';
import './reference-depth.css';

function complexityLabel(raw: string): string {
  return raw.split('|')[0]?.trim() ?? raw;
}

/** Broad cards (arrays, strings, design…) carry no lesson package — don't offer a dead link. */
function hasLesson(cardId: string): boolean {
  return !!getPatternLesson(cardId);
}

/** Pattern cards — playbook library with open-lesson actions. */
function PatternCards() {
  const { item } = useCanvasStatic();
  const actions = useCanvasActionsOptional();
  const canOpen = !!actions?.openPatternLesson;
  const cards = patternsForTags(item.tags);

  if (cards.length === 0) {
    return (
      <EmptyState
        icon={<GraduationCapIcon className="h-5 w-5" />}
        title="No pattern yet"
        hint="This problem's tags have no pattern playbook."
      />
    );
  }

  return (
    <div className="pattern-library nowheel ws-scroll nodrag">
      <header className="pattern-library__header">
        <span className="pattern-library__icon" aria-hidden>
          <BrainIcon />
        </span>
        <div>
          <span className="pattern-library__eyebrow">
            <SparklesIcon aria-hidden />
            Pattern intelligence
          </span>
          <h2>{cards.length === 1 ? 'Your pattern playbook' : 'Your pattern stack'}</h2>
          <p>
            {cards.length} {cards.length === 1 ? 'strategy' : 'strategies'} connected to this
            problem.
          </p>
        </div>
      </header>

      <div className="pattern-library__list">
        {cards.map((card, index) => (
          <article key={card.id} className="pattern-library__card">
            <header>
              <span className="pattern-library__index">{String(index + 1).padStart(2, '0')}</span>
              <div className="pattern-library__title">
                <h3>{card.title}</h3>
                <span>{complexityLabel(card.complexity)}</span>
              </div>
              <Tooltip
                label={hasLesson(card.id) && canOpen ? `Open ${card.title} playbook` : undefined}
                side="left"
              >
                <button
                  tabIndex={0}
                  type="button"
                  className="pattern-library__open"
                  onClick={() => actions?.openPatternLesson?.(normalizePatternLessonId(card.id))}
                  disabled={!canOpen || !hasLesson(card.id)}
                  aria-label={`Open lesson: ${card.title}`}
                >
                  <ArrowUpRightIcon aria-hidden />
                </button>
              </Tooltip>
            </header>

            <p className="pattern-library__idea">{card.idea}</p>

            <div className="pattern-library__use">
              <RouteIcon aria-hidden />
              <span>
                <strong>Reach for it when</strong>
                {card.whenToUse}
              </span>
            </div>

            <footer>
              <span>{card.realWorld}</span>
              <button
                tabIndex={0}
                type="button"
                onClick={() => actions?.openPatternLesson?.(normalizePatternLessonId(card.id))}
                // Mirrors the guard on the card above: a pattern with no lesson
                // has no playbook to open, so the button stayed live and did
                // nothing.
                disabled={!canOpen || !hasLesson(card.id)}
              >
                Open playbook
                <ArrowUpRightIcon aria-hidden />
              </button>
            </footer>
          </article>
        ))}
      </div>
    </div>
  );
}

type ReferenceTab = 'pattern' | 'editorial' | 'similar' | 'cheat' | 'hints';

/**
 * Merged "Reference" panel (kind `pattern`, absorbs cheatsheet + hints). One
 * sectioned body switched by a sub-tab rail: Pattern cards · Editorial ·
 * Similar · Cheat sheet · Hints. Sections are gated per interview toggle —
 * Pattern/Hints on `hideHints`, Editorial/Cheat sheet on `hideSolutions`
 * (the editorial names the optimal approach, so it is a solution spoiler).
 * Similar problems are navigation, not an answer, so they stay available.
 */
export function PatternPanelBody() {
  const { hideHints, hideSolutions } = useReferenceGating();
  const tabs: { v: ReferenceTab; label: string }[] = [
    ...(!hideHints ? ([{ v: 'pattern', label: 'Pattern' }] as const) : []),
    ...(!hideSolutions ? ([{ v: 'editorial', label: 'Editorial' }] as const) : []),
    { v: 'similar', label: 'Similar' },
    ...(!hideSolutions ? ([{ v: 'cheat', label: 'Cheat sheet' }] as const) : []),
    ...(!hideHints ? ([{ v: 'hints', label: 'Hints' }] as const) : []),
  ];
  const [active, setActive] = useState<ReferenceTab>('pattern');
  const current = tabs.find((t) => t.v === active)?.v ?? tabs[0]?.v;

  if (!current) return null;

  return (
    <div className="reference-panel reference-panel--merged flex min-h-0 flex-1 flex-col gap-2 overflow-hidden">
      {tabs.length > 1 && (
        <div className="reference-panel__tabs shrink-0">
          <MiniTabs value={current} options={tabs} onChange={setActive} label="Reference view" />
        </div>
      )}
      <div className="reference-panel__section flex min-h-0 flex-1 flex-col overflow-hidden">
        {current === 'pattern' && <PatternCards />}
        {current === 'editorial' && <EditorialPanelBody />}
        {current === 'similar' && <SimilarPanelBody />}
        {current === 'cheat' && <CheatPanelBody />}
        {current === 'hints' && <HintsPanelBody />}
      </div>
    </div>
  );
}
