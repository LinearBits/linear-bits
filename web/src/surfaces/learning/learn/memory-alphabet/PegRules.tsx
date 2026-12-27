import {
  ArrowRightIcon,
  BadgeCheckIcon,
  BrainIcon,
  FilmIcon,
  Link2Icon,
  Repeat2Icon,
  SparklesIcon,
  TargetIcon,
  ZapIcon,
  type LucideIcon,
} from 'lucide-react';
import type { CSSProperties } from 'react';
import { DRILL_MIN_PEGS } from './drillQuestions';
import { useMemoryAlphabetLocale } from './memoryAlphabetLocale';
import { ALL_PEGS } from './pegs';

export const MEMORY_ALPHABET_PEG_COUNT = ALL_PEGS.length;

export interface PegRulesProps {
  chosenCount: number;
  /**
   * Distinct picture names the drill can ask. Peg slots are not enough: two
   * pegs named "My cat" count as one picture, and the drill stays shut until
   * four names exist. Omitted only when the caller has not resolved choices;
   * then the peg count is the picture count.
   */
  readyPictureCount?: number;
  onAction?: () => void;
}

type ReadinessStage = 'start' | 'unlock' | 'practice' | 'complete';

const RULE_ICONS: readonly LucideIcon[] = [Link2Icon, ZapIcon, FilmIcon, SparklesIcon, Repeat2Icon];

const ROOT_STYLE = {
  display: 'grid',
  inlineSize: '100%',
  minInlineSize: 0,
  boxSizing: 'border-box',
} satisfies CSSProperties;

const RULE_GRID_STYLE = {
  display: 'grid',
  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
  minInlineSize: 0,
  margin: 0,
  padding: 0,
  listStyle: 'none',
} satisfies CSSProperties;

const TEXT_WRAP_STYLE = {
  minInlineSize: 0,
  overflowWrap: 'anywhere',
} satisfies CSSProperties;

function normalizeChosenCount(chosenCount: number): number {
  if (!Number.isFinite(chosenCount)) return 0;
  return Math.min(MEMORY_ALPHABET_PEG_COUNT, Math.max(0, Math.trunc(chosenCount)));
}

function normalizePictureCount(pictureCount: number): number {
  if (!Number.isFinite(pictureCount)) return 0;
  return Math.min(MEMORY_ALPHABET_PEG_COUNT, Math.max(0, Math.trunc(pictureCount)));
}

function readinessStage(chosenCount: number, pictureCount: number): ReadinessStage {
  if (chosenCount === 0) return 'start';
  if (chosenCount >= MEMORY_ALPHABET_PEG_COUNT) return 'complete';
  if (pictureCount < DRILL_MIN_PEGS) return 'unlock';
  return 'practice';
}

export function PegRules({ chosenCount, readyPictureCount, onAction }: PegRulesProps) {
  const locale = useMemoryAlphabetLocale();
  const chosen = normalizeChosenCount(chosenCount);
  const pictures = normalizePictureCount(readyPictureCount ?? chosen);
  const stage = readinessStage(chosen, pictures);
  const cue =
    stage === 'start'
      ? locale.rules.cue.start
      : stage === 'unlock'
        ? locale.rules.cue.unlock(DRILL_MIN_PEGS - pictures)
        : stage === 'practice'
          ? locale.rules.cue.practice(pictures)
          : locale.rules.cue.complete;
  const StageIcon =
    stage === 'complete' ? BadgeCheckIcon : stage === 'practice' ? BrainIcon : TargetIcon;
  const progress = locale.rules.progress(chosen, MEMORY_ALPHABET_PEG_COUNT);
  const actionContent = (
    <>
      <span style={TEXT_WRAP_STYLE}>{cue.action}</span>
      <ArrowRightIcon
        aria-hidden
        style={{ inlineSize: '0.9rem', blockSize: '0.9rem', flex: '0 0 auto' }}
      />
    </>
  );

  return (
    <aside
      className="peg-rules peg-inspector"
      aria-label={locale.rules.label}
      lang={locale.language}
      dir={locale.direction}
      style={ROOT_STYLE}
    >
      <div className="peg-rules__head">
        <h2 className="peg-rules__title" style={TEXT_WRAP_STYLE}>
          {locale.rules.title}
        </h2>
        <span className="peg-rules__badge" aria-label={progress}>
          {chosen}/{MEMORY_ALPHABET_PEG_COUNT}
        </span>
      </div>

      <ol className="peg-rules__list" style={RULE_GRID_STYLE}>
        {locale.rules.items.map((rule, index) => {
          const Icon = RULE_ICONS[index]!;
          return (
            <li
              key={rule.title}
              className="peg-rules__item"
              style={index === locale.rules.items.length - 1 ? { gridColumn: '1 / -1' } : undefined}
            >
              <span className="peg-rules__icon" aria-hidden data-rule-icon>
                <Icon strokeWidth={2.2} />
              </span>
              <span className="peg-rules__copy" style={TEXT_WRAP_STYLE}>
                <strong className="peg-rules__item-title">{rule.title}</strong>
                <span className="peg-rules__item-detail">{rule.detail}</span>
              </span>
            </li>
          );
        })}
      </ol>

      <div className="peg-rules__cue" data-stage={stage}>
        <span className="peg-rules__icon peg-rules__cue-icon" aria-hidden>
          <StageIcon strokeWidth={2.2} />
        </span>
        <div className="peg-rules__cue-body" style={TEXT_WRAP_STYLE}>
          <div role="status" aria-live="polite" aria-atomic="true" style={TEXT_WRAP_STYLE}>
            <strong className="peg-rules__cue-title">{cue.title}</strong>
            <span className="peg-rules__cue-detail">{cue.detail}</span>
          </div>
          <div
            className="peg-rules__progress"
            role="progressbar"
            aria-label={progress}
            aria-valuemin={0}
            aria-valuemax={MEMORY_ALPHABET_PEG_COUNT}
            aria-valuenow={chosen}
            aria-valuetext={progress}
          >
            <span
              className="peg-rules__progress-fill"
              aria-hidden
              style={{
                inlineSize: `${Math.round((chosen / MEMORY_ALPHABET_PEG_COUNT) * 100)}%`,
              }}
            />
          </div>
          {onAction ? (
            <button
              tabIndex={0}
              type="button"
              className="peg-rules__action mas-button mas-button--primary"
              onClick={onAction}
              style={{
                inlineSize: '100%',
                minInlineSize: 0,
                whiteSpace: 'normal',
              }}
            >
              {actionContent}
            </button>
          ) : (
            <span className="peg-rules__action-label">{actionContent}</span>
          )}
        </div>
      </div>
    </aside>
  );
}
