import { useMemo } from 'react';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
  EyeOffIcon,
  NotebookPenIcon,
  TimerIcon,
} from 'lucide-react';
import { CompanyAvatar } from '@/components/shared/CompanyAvatar';
import type { ProblemBrief, ProblemBriefPoint } from '@/content/problemBriefs';
import type { Item } from '@/content/types';
import type { IdeaNote } from './ideaBoardDocument';
import { useSharedNoteMeta } from './ideaCardBodyKit';
import {
  briefPointHiddenWhenBlind,
  caseValueText,
  problemAttemptMinutes,
  problemBlurb,
  problemCompanies,
  problemLevel,
} from './ideaProblemNode';
import type { IdeaNodeBodyProps } from './ideaNodeTypes';

const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

export function ProblemNotes({ note, board }: Pick<IdeaNodeBodyProps, 'note' | 'board'>) {
  const notes = note.body.trim();
  return notes ? (
    <p className="idea-problem__notes">
      <NotebookPenIcon size={11} aria-hidden />
      <span>{notes}</span>
    </p>
  ) : (
    <p className="idea-problem__notes idea-problem__notes--empty">
      {board.canEdit ? 'Double-click or press Enter to add team notes' : 'No team notes yet.'}
    </p>
  );
}

function constraintItems(point: ProblemBriefPoint): string[] {
  if (point.items?.length) return point.items.map((item) => item.trim()).filter(Boolean);
  return point.text
    .split(/\s*[·|]\s*|\n+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function BriefPoints({ points, blind }: { points: readonly ProblemBriefPoint[]; blind: boolean }) {
  const shown = points.filter((point) => !(blind && briefPointHiddenWhenBlind(point.kind)));
  if (!shown.length) return null;
  return (
    <ol className="idea-problem__points" aria-label="Problem brief">
      {shown.map((point, index) => (
        <li key={`${point.kind}:${index}`} className="idea-problem__point" data-kind={point.kind}>
          <span className="idea-problem__point-label">{point.label}</span>
          {point.kind === 'constraints' ? (
            <ul className="idea-problem__bounds" aria-label="Input bounds">
              {constraintItems(point).map((item, chip) => (
                <li key={`${chip}:${item}`}>
                  <code>{item}</code>
                </li>
              ))}
            </ul>
          ) : point.code || point.kind === 'equation' ? (
            <code className="idea-problem__point-code">{point.text}</code>
          ) : (
            <p className="idea-problem__point-text">{point.text}</p>
          )}
        </li>
      ))}
    </ol>
  );
}

function ProblemFacts({ item, note, blind }: { item: Item; note: IdeaNote; blind: boolean }) {
  const tags = item.tags;
  const minutes = item.estimatedMinutes;
  const timed =
    note.status === 'working' && isNumber(note.meta.timedAt)
      ? problemAttemptMinutes(note, problemLevel(item.difficulty))
      : null;
  if (!blind && !tags.length && !minutes && timed === null) return null;
  return (
    <ul className="idea-problem__facts" aria-label="Problem facts">
      {blind ? (
        <li className="idea-problem__fact">
          <EyeOffIcon size={10} aria-hidden /> Pattern hidden
        </li>
      ) : (
        tags.slice(0, 3).map((tag) => (
          <li key={tag} className="idea-problem__tag">
            #{tag}
          </li>
        ))
      )}
      {minutes ? (
        <li className="idea-problem__fact" title="Estimated time">
          <ClockIcon size={10} aria-hidden /> {minutes} min
        </li>
      ) : null}
      {timed !== null ? (
        <li className="idea-problem__fact idea-problem__fact--live">
          <TimerIcon size={10} aria-hidden /> Timed · {timed} min
        </li>
      ) : null}
    </ul>
  );
}

export function BriefFace({
  item,
  note,
  brief,
  blind,
}: {
  item: Item;
  note: IdeaNote;
  brief: ProblemBrief | null | undefined;
  blind: boolean;
}) {
  const points = brief?.points ?? [];
  const blurb = problemBlurb(item);
  return (
    <div className="idea-problem__face idea-problem__face--brief">
      {points.length ? (
        <BriefPoints points={points} blind={blind} />
      ) : blurb ? (
        <p className="idea-problem__statement">{blurb}</p>
      ) : brief === undefined ? (
        <p className="idea-problem__statement idea-problem__statement--empty" role="status">
          Loading the brief…
        </p>
      ) : (
        <p className="idea-problem__statement idea-problem__statement--empty">No brief yet.</p>
      )}
      <ProblemFacts item={item} note={note} blind={blind} />
    </div>
  );
}

export function CasesFace({
  note,
  board,
  brief,
}: {
  note: IdeaNote;
  board: IdeaNodeBodyProps['board'];
  brief: ProblemBrief | null | undefined;
}) {
  const cases = brief?.cases ?? [];
  const [wanted, setCase] = useSharedNoteMeta(note, board, 'case', 0, isNumber);
  if (!cases.length) {
    return (
      <p className="idea-problem__statement idea-problem__statement--empty" role="status">
        {brief === undefined ? 'Loading the cases…' : 'No test cases on this problem yet.'}
      </p>
    );
  }
  const index = Math.max(0, Math.min(cases.length - 1, Math.round(wanted)));
  const current = cases[index]!;
  const step = (delta: number) => setCase((index + delta + cases.length) % cases.length);
  return (
    <div className="idea-problem__face idea-problem__face--cases" data-testid="idea-problem-cases">
      <div className="idea-problem__case-nav">
        <span className="idea-problem__case-label">{current.label || `Example ${index + 1}`}</span>
        <span className="idea-problem__case-count">
          {index + 1} of {cases.length}
        </span>
        <button
          tabIndex={0}
          type="button"
          aria-label="Previous case"
          disabled={cases.length < 2}
          onClick={() => step(-1)}
        >
          <ChevronLeftIcon size={12} aria-hidden />
        </button>
        <button
          tabIndex={0}
          type="button"
          aria-label="Next case"
          disabled={cases.length < 2}
          onClick={() => step(1)}
        >
          <ChevronRightIcon size={12} aria-hidden />
        </button>
      </div>
      <dl className="idea-problem__io">
        <div className="idea-problem__io-cell">
          <dt>Input</dt>
          <dd>
            <pre>{caseValueText(current.input)}</pre>
          </dd>
        </div>
        <div className="idea-problem__io-cell idea-problem__io-cell--out">
          <dt>Output</dt>
          <dd>
            <pre>{caseValueText(current.output)}</pre>
          </dd>
        </div>
      </dl>
      {current.note?.trim() ? (
        <p className="idea-problem__case-note">{current.note.trim()}</p>
      ) : null}
    </div>
  );
}

export function PageFace({
  item,
  note,
  board,
  brief,
  blind,
}: {
  item: Item;
  note: IdeaNote;
  board: IdeaNodeBodyProps['board'];
  brief: ProblemBrief | null | undefined;
  blind: boolean;
}) {
  const { shown, more } = useMemo(() => problemCompanies(item), [item]);
  return (
    <div className="idea-problem__face idea-problem__face--page" data-testid="idea-problem-page">
      {shown.length ? (
        <p className="idea-problem__reported">
          <span>Community-reported at</span>
          {shown.map((company) => (
            <span key={company.id} className="idea-problem__company">
              <CompanyAvatar company={company} size="sm" />
              {company.name}
            </span>
          ))}
          {more ? <span className="idea-problem__company">+{more}</span> : null}
        </p>
      ) : null}
      <section className="idea-problem__sheet" aria-label="Brief">
        <h4 className="idea-problem__sheet-head">Brief</h4>
        <BriefFace item={item} note={note} brief={brief} blind={blind} />
      </section>
      <section className="idea-problem__sheet" aria-label="Test cases">
        <h4 className="idea-problem__sheet-head">Test cases</h4>
        <CasesFace note={note} board={board} brief={brief} />
      </section>
      <section className="idea-problem__sheet idea-problem__sheet--notes" aria-label="Team notes">
        <h4 className="idea-problem__sheet-head">Team notes</h4>
        <ProblemNotes note={note} board={board} />
      </section>
    </div>
  );
}
