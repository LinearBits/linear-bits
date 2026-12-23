import {
  BriefcaseIcon,
  TriangleAlertIcon,
  ListChecksIcon,
  NotebookTabsIcon,
  RulerIcon,
  SigmaIcon,
  TargetIcon,
  type LucideIcon,
} from 'lucide-react';
import { countLabel } from '@/lib/utils/plural';
import { useEffect, useMemo } from 'react';
import type { ProblemBriefPoint, ProblemBriefPointKind } from '@/content/problemBriefs';
import type { Item } from '@/content/types';
import { tokenizeBriefEquation, type BriefEquationToken } from '@/content/problemBriefStructure';
import {
  isFormulaLikeBriefText,
  markKey,
  seedKeysForBriefPoints,
} from '@/lib/problem/briefGuidedTerms';
import { useAuthOptional } from '@/platform/session/authContext';
import { useBriefGuidedMarks, useBriefGuidedMode } from '@/store/user-prefs/briefGuidedPrefs';
import { deriveCoachHighlightKeys, useCoachHighlights } from '@/store/user-prefs/coachHighlights';
import { BriefGuidedHint } from './BriefGuidedHint';
import { BriefGuidedText } from './BriefGuidedText';
import { ProblemBoundChip } from './ProblemBoundPopover';
import { RecipeRecallMiniCanvas } from './RecipeRecallMiniCanvas';

export { ProblemCaseIo, type ProblemCaseIoCase } from './ProblemCaseIo';

const POINT_ICONS: Readonly<Record<ProblemBriefPointKind, LucideIcon>> = {
  description: TargetIcon,
  constraints: RulerIcon,
  notes: NotebookTabsIcon,
  equation: SigmaIcon,
  recipe: ListChecksIcon,
  pitfall: TriangleAlertIcon,
  applications: BriefcaseIcon,
};

function constraintItems(point: ProblemBriefPoint): string[] {
  if (point.items?.length) {
    return point.items.map((item) => item.trim()).filter(Boolean);
  }
  return (point.text || '')
    .split(/\s*[·|]\s*|\n+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function BriefConstraints({
  point,
  pointIndex,
  guided,
  marks,
  onToggle,
  seedKeys,
  coachKeys,
}: {
  point: ProblemBriefPoint;
  pointIndex: number;
  guided: boolean;
  marks: ReadonlySet<string>;
  onToggle: (key: string) => void;
  seedKeys?: ReadonlySet<string>;
  coachKeys?: ReadonlySet<string>;
}) {
  const items = constraintItems(point);
  if (items.length === 0) return null;
  return (
    <ul className="problem-brief-bounds" aria-label="Input bounds">
      {items.map((item, chipIndex) => (
        <ProblemBoundChip
          key={`${chipIndex}:${item}`}
          constraint={item}
          allConstraints={items}
          className="problem-brief-bounds__chip"
          hasInteractiveChild={guided}
        >
          {guided || coachKeys?.has(markKey(pointIndex, chipIndex)) ? (
            <BriefGuidedText
              text={item}
              pointIndex={pointIndex}
              guided={guided}
              marks={marks}
              onToggle={onToggle}
              asChip
              chipIndex={chipIndex}
              {...(seedKeys ? { seedKeys } : {})}
              {...(coachKeys ? { coachKeys } : {})}
              className="problem-brief-bounds__guided"
            />
          ) : (
            <code>{item}</code>
          )}
        </ProblemBoundChip>
      ))}
    </ul>
  );
}

function BriefEquation({ text }: { text: string }) {
  const tokens = tokenizeBriefEquation(text);
  return (
    <code className="problem-brief-timeline__code problem-brief-timeline__code--equation">
      {tokens.map((token, index) => (
        <BriefEquationTokenSpan key={`${index}-${token.kind}-${token.value}`} token={token} />
      ))}
    </code>
  );
}

function BriefEquationTokenSpan({ token }: { token: BriefEquationToken }) {
  if (token.kind === 'text') return token.value;
  return (
    <span className={`problem-brief-eq__${token.kind}`} data-eq-kind={token.kind}>
      {token.value}
    </span>
  );
}

export function BriefStatements({
  points = [],
  itemId,
  item,
}: {
  points?: readonly ProblemBriefPoint[];
  /** When set, enables Guided mode (scratch-circle important words). */
  itemId?: string;
  item?: Item;
}) {
  const [guided] = useBriefGuidedMode();
  const auth = useAuthOptional();
  const accountId =
    auth && !auth.loading && !auth.authUnavailable && !auth.isAnonymous && !auth.impersonating
      ? (auth.profile?.id ?? auth.userId ?? '')
      : '';
  const coach = useCoachHighlights(
    accountId,
    item?.id === itemId ? (itemId ?? '') : '',
    item?.contentVersion ?? '',
  );
  const { marks, touched, canUndo, toggleMark, undoLastMark, seedMarks } = useBriefGuidedMarks(
    itemId ?? '',
  );

  const seedKeys = useMemo(() => (itemId ? seedKeysForBriefPoints(points) : []), [itemId, points]);

  useEffect(() => {
    if (!itemId || !guided || touched) return;
    seedMarks(seedKeys);
  }, [guided, itemId, seedKeys, seedMarks, touched]);

  const seedKeySet = useMemo(() => new Set(seedKeys), [seedKeys]);
  const coachKeys = useMemo(
    () => (coach.visible ? deriveCoachHighlightKeys(points, coach.terms) : new Set<string>()),
    [coach.visible, coach.terms, points],
  );

  if (points.length === 0) return null;

  const canGuide = !!itemId;
  const markCount = marks.size;
  const recipeIndex = points.findIndex((point) => point.kind === 'recipe');
  const notesIndex = points.findIndex((point) => point.kind === 'notes');
  const pairNotesWithRecipe = notesIndex >= 0 && recipeIndex >= 0;

  const renderPoint = (point: ProblemBriefPoint, index: number) => {
    const Icon = POINT_ICONS[point.kind];
    const asRecipe = point.kind === 'recipe';
    const asEquation = point.kind === 'equation';
    const asConstraints = point.kind === 'constraints';
    const asCode =
      !asRecipe &&
      !asConstraints &&
      (point.code || asEquation || isFormulaLikeBriefText(point.text));
    return (
      <>
        <span className="problem-brief-timeline__marker" aria-hidden>
          <Icon strokeWidth={2} />
        </span>
        <div className="problem-brief-timeline__body">
          <span className="problem-brief-timeline__label">{point.label}</span>
          {asRecipe ? (
            <RecipeRecallMiniCanvas recipe={point.text} />
          ) : asConstraints ? (
            <BriefConstraints
              point={point}
              pointIndex={index}
              guided={canGuide && guided}
              marks={marks}
              onToggle={toggleMark}
              seedKeys={seedKeySet}
              coachKeys={coachKeys}
            />
          ) : asEquation ? (
            <BriefEquation text={point.text} />
          ) : asCode ? (
            <code className="problem-brief-timeline__code">{point.text}</code>
          ) : (
            <BriefGuidedText
              text={point.text}
              pointIndex={index}
              guided={canGuide && guided}
              marks={marks}
              onToggle={toggleMark}
              className="problem-brief-timeline__text"
              pictographSize={point.kind === 'description' ? 'lg' : 'md'}
              seedKeys={seedKeySet}
              coachKeys={coachKeys}
            />
          )}
        </div>
      </>
    );
  };

  return (
    <div
      className="problem-brief-guided nodrag nopan nowheel"
      data-guided={canGuide && guided ? 'true' : undefined}
      data-coach-highlights={coachKeys.size > 0 ? 'true' : undefined}
      onKeyDown={(e) => {
        if (!canGuide || !guided || !canUndo) return;
        const mod = e.metaKey || e.ctrlKey;
        if (!mod || e.key.toLowerCase() !== 'z' || e.shiftKey || e.altKey) return;
        const target = e.target as HTMLElement | null;
        if (target?.closest('input, textarea, [contenteditable="true"]')) return;
        e.preventDefault();
        undoLastMark();
      }}
    >
      {canGuide ? <BriefGuidedHint /> : null}
      {canGuide && guided ? (
        <span className="problem-brief-guided__live" aria-live="polite">
          {markCount === 0
            ? 'No words circled'
            : markCount === 1
              ? '1 word circled'
              : `${countLabel(markCount, 'word')} circled`}
        </span>
      ) : null}
      <ol className="problem-brief-timeline" aria-label="Problem brief">
        {points.flatMap((point, index) => {
          if (pairNotesWithRecipe && index === recipeIndex) return [];

          if (pairNotesWithRecipe && index === notesIndex) {
            const recipe = points[recipeIndex]!;
            return [
              <li
                key={`notes-recipe:${index}:${recipeIndex}`}
                className="problem-brief-timeline__item problem-brief-timeline__item--pair"
                data-brief-kind="notes-recipe"
              >
                <div
                  className="problem-brief-timeline__pair"
                  role="group"
                  aria-label="Notes and Remember"
                >
                  <div className="problem-brief-timeline__pair-col" data-brief-kind="notes">
                    {renderPoint(point, index)}
                  </div>
                  <div className="problem-brief-timeline__pair-col" data-brief-kind="recipe">
                    {renderPoint(recipe, recipeIndex)}
                  </div>
                </div>
              </li>,
            ];
          }

          return [
            <li
              key={`${point.kind}:${index}:${point.text.slice(0, 64)}`}
              className="problem-brief-timeline__item"
              data-brief-kind={point.kind}
            >
              {renderPoint(point, index)}
            </li>,
          ];
        })}
      </ol>
    </div>
  );
}
