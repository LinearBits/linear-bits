import { cn } from '@/lib/utils/cn';

export interface DojoPlayBriefProps {
  levelNum: number;
  levelCount: number;
  title: string;
  objective: string;
  /** Optional level-specific rule or mode hint; takes precedence over the lesson snippet. */
  detail?: string | undefined;
  /** Full lesson copy; its first sentence is shown when `detail` is absent. */
  lesson?: string | undefined;
  /** Action budget for three stars. Shown as its own column when the level has one. */
  par?: number | undefined;
  className?: string | undefined;
}

export function firstLessonSentence(lesson?: string): string | undefined {
  const trimmed = lesson?.trim();
  if (!trimmed) return undefined;
  const match = trimmed.match(/^.+?[.!?](?=\s|$)/);
  return (match?.[0] ?? trimmed).trim();
}

const SCRIBBLE_INKS = ['green', 'blue', 'pink', 'purple'] as const;

export type DojoScribbleInk = (typeof SCRIBBLE_INKS)[number];

/** Marker color for the rule line, cycling with the level so a ladder
 *  doesn't stamp the same ink on every rung. */
export function scribbleInkForLevel(levelNum: number): DojoScribbleInk {
  const index = Math.abs(Math.trunc(levelNum) - 1) % SCRIBBLE_INKS.length;
  return SCRIBBLE_INKS[index] ?? 'green';
}

export function resolveBriefNote(
  detail?: string,
  lesson?: string,
): {
  note: string | undefined;
  fullText: string | undefined;
} {
  const cleanDetail = detail?.trim();
  const cleanLesson = lesson?.trim();
  if (cleanDetail) {
    return {
      note: cleanDetail,
      fullText: cleanLesson ? `${cleanDetail}\n\n${cleanLesson}` : cleanDetail,
    };
  }
  if (cleanLesson) {
    return {
      note: firstLessonSentence(cleanLesson),
      fullText: cleanLesson,
    };
  }
  return { note: undefined, fullText: undefined };
}

export interface DojoBriefClause {
  name: string;
  value: string;
}

/** A rule written as one `Name → value` per line becomes its own columns.
 *  Any other note stays a single Rule or Lesson cell. */
export function briefClauses(note?: string): DojoBriefClause[] | null {
  const trimmed = note?.trim();
  if (!trimmed) return null;
  const lines = trimmed
    .replace(/^Rule:\s*/i, '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length < 2) return null;
  const clauses: DojoBriefClause[] = [];
  for (const line of lines) {
    const arrow = line.indexOf('→');
    if (arrow <= 0) return null;
    const name = line.slice(0, arrow).trim();
    const value = line
      .slice(arrow + 1)
      .trim()
      .replace(/\.$/, '');
    if (!name || !value || value.includes('→')) return null;
    clauses.push({ name, value });
  }
  return clauses;
}

export function briefRuleText(note?: string): string | undefined {
  const trimmed = note?.trim();
  if (!trimmed) return undefined;
  return trimmed.replace(/^Rule:\s*/i, '').trim() || undefined;
}

/**
 * Level brief anchored at the top of the play column. Each fact is a named
 * column — level, challenge, goal, the decision rule, and par — so the board
 * can start on the first keypress without a paragraph to decode.
 */
export function DojoPlayBrief({
  levelNum,
  levelCount,
  title,
  objective,
  detail,
  lesson,
  par,
  className,
}: DojoPlayBriefProps) {
  const { note, fullText } = resolveBriefNote(detail, lesson);
  const lessonText = lesson?.trim();
  const expandedLesson =
    lessonText && note && lessonText.startsWith(note)
      ? lessonText.slice(note.length).trim()
      : lessonText;
  const clauses = briefClauses(note);
  const ruleText = clauses ? undefined : briefRuleText(note);
  const ruleLabel = detail?.trim() ? 'Rule' : 'Lesson';

  return (
    <section
      aria-label={`Level ${levelNum} of ${levelCount}: ${title}`}
      title={fullText}
      className={cn('dojo-play-brief', className)}
    >
      <dl className={cn('dojo-play-brief__cols', par != null && 'dojo-play-brief__cols--par')}>
        <div className="dojo-brief-col dojo-brief-col--level">
          <dt>Level</dt>
          <dd className="dojo-play-brief__step tabular-nums">
            {levelNum} / {levelCount}
          </dd>
        </div>
        <div className="dojo-brief-col dojo-brief-col--challenge">
          <dt>Challenge</dt>
          <dd>
            <h2 className="dojo-play-brief__title">{title}</h2>
          </dd>
        </div>
        <div className="dojo-brief-col dojo-brief-col--goal">
          <dt>Goal</dt>
          <dd className="dojo-play-brief__objective">{objective}</dd>
        </div>
        {par != null ? (
          <div className="dojo-brief-col dojo-brief-col--par">
            <dt>Par</dt>
            <dd
              className="dojo-play-brief__par tabular-nums"
              title="Three stars at this many actions."
            >
              <span className="dojo-play-brief__par-value">{par}</span>
              <span className="dojo-play-brief__par-unit">actions</span>
            </dd>
          </div>
        ) : null}
        {clauses ? (
          <div className="dojo-brief-col dojo-brief-col--clauses">
            <dt className="sr-only">Rules</dt>
            <dd>
              <div
                className="dojo-brief-clauses dojo-scribble"
                data-ink={scribbleInkForLevel(levelNum)}
                title={fullText}
              >
                {clauses.map((clause) => (
                  <div className="dojo-brief-clause" key={clause.name}>
                    <span className="dojo-brief-kicker">{clause.name}</span>
                    <span className="dojo-scribble__line">{clause.value}</span>
                  </div>
                ))}
              </div>
            </dd>
          </div>
        ) : ruleText ? (
          <div className="dojo-brief-col dojo-brief-col--rule">
            <dt>{ruleLabel}</dt>
            <dd>
              <p
                className={cn(
                  'dojo-play-brief__note dojo-scribble',
                  expandedLesson && 'dojo-play-brief__note--expandable',
                )}
                data-ink={scribbleInkForLevel(levelNum)}
                title={fullText}
              >
                <span className="dojo-scribble__line">{ruleText}</span>
              </p>
            </dd>
          </div>
        ) : null}
      </dl>
      {expandedLesson ? (
        <details className="dojo-play-brief__lesson">
          <summary>Read full lesson</summary>
          <p>{expandedLesson}</p>
        </details>
      ) : null}
    </section>
  );
}
