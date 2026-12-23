/**
 * Problem node — a catalog problem on the Ideas board, laid out like the
 * problem page in miniature. The header carries difficulty and the companies
 * it was reported at; the body has three faces the room shares (`meta.view`):
 * the Brief (recognise it, bounds, invariant, watch out…), the test Cases
 * (one at a time, `meta.case`) and the team's Notes (double-click edits).
 * A spread row along the bottom adds or jumps to the page's other panels as
 * their own cards: the replay, the reference solution, the memory room and
 * the hands-on game. A locked problem shows only its title, chips and a lock.
 */
import { useEffect, useMemo, useState, type KeyboardEvent, type ReactNode } from 'react';
import {
  BookOpenTextIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CircleCheckIcon,
  ClockIcon,
  EyeOffIcon,
  LogInIcon,
  NotebookPenIcon,
  SparklesIcon,
  TimerIcon,
} from 'lucide-react';
import { CompanyAvatar } from '@/components/shared/CompanyAvatar';
import { getLiveCatalog, useCatalogItem } from '@/content/catalogStore';
import type { ProblemBrief, ProblemBriefPoint } from '@/content/problemBriefs';
import type { Item } from '@/content/types';
import { useProblemBrief } from '@/surfaces/learning/sync/useProblemBrief';
import { useCatalogItemAccess } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import {
  mergeCatalogItemAccess,
  usePracticeAccess,
} from '@/surfaces/learning/learn/premium/practiceAccess';
import {
  enrichProblemBriefWithMemory,
  useProblemStudioMemory,
} from '@/surfaces/learning/panels/problem/problemStudioMemory';
import { lockedLine, useAppEntityAccess } from './appEntities/appEntityAccess';
import { candidatePolicy } from './ideaBoardViewer';
import type { IdeaNote } from './ideaBoardDocument';
import { useSharedNoteMeta } from './ideaCardBodyKit';
import { IdeaNotesEditor } from './ideaCardNotesEditor';
import {
  SettingsNumber,
  SettingsRow,
  SettingsSegmented,
  SettingsSelect,
  SettingsSwitch,
} from './IdeaSettingsControls';
import {
  ATTEMPT_MINUTES_MAX,
  ATTEMPT_MINUTES_MIN,
  briefPointHiddenWhenBlind,
  caseValueText,
  isProblemView,
  PROBLEM_LEVEL_LABEL,
  PROBLEM_LEVEL_TONE,
  PROBLEM_VIEW_LABEL,
  PROBLEM_VIEWS,
  problemAttemptMinutes,
  problemBlurb,
  problemCompanies,
  problemLevel,
  solvedLabel,
  timedAttemptMinutes,
  type ProblemView,
} from './ideaProblemNode';
import type { IdeaNodeBodyProps, IdeaNodeKindModule } from './ideaNodeTypes';
import { SpreadRow, problemStudioUrl, problemTitle, solutionAllowed } from './ideaProblemSpread';
import { problemActions, setSolved } from './ideaProblemActions';
import './idea-node-problem.css';

const NO_INPUTS = [] as const;
const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

// ---- notes ------------------------------------------------------------------

function ProblemNotes({ note, board }: Pick<IdeaNodeBodyProps, 'note' | 'board'>) {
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

// ---- brief ------------------------------------------------------------------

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
  // `timedMinutes` alone is the chosen length; `timedAt` says an attempt is running.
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

function BriefFace({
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

// ---- page -------------------------------------------------------------------

/**
 * The problem page's first column on one sheet: who reports it, the brief,
 * the test cases and the team's notes, top to bottom.
 */
function PageFace({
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

// ---- cases ------------------------------------------------------------------

function CasesFace({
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

// ---- the spread row ---------------------------------------------------------

/**
 * Which spread parts a problem can have, and whether this viewer may add each.
 * The page's panels (replay, solution, room, game) are offered everywhere; the
 * rest of a study set only where the board already holds some of it, or on a
 * card that asks for the whole set (a study canvas's problem card).
 */

function ProblemFace({ item, ...props }: IdeaNodeBodyProps & { item: Item }) {
  const { note, board, env, far, onStage = true } = props;
  const access = useAppEntityAccess({ type: 'catalog', itemId: item.id });
  const practice = mergeCatalogItemAccess(usePracticeAccess(), useCatalogItemAccess(item.id));
  const allowSolution = practice.state === 'open';
  useEffect(() => {
    solutionAllowed.set(note.id, allowSolution);
    return () => {
      solutionAllowed.delete(note.id);
    };
  }, [note.id, allowSolution]);
  // Load once the card is first seen up close, then keep it: zooming out or
  // panning away must not drop the brief and refetch it on the way back.
  const visible = !far && onStage;
  const [seen, setSeen] = useState(visible);
  if (visible && !seen) setSeen(true);
  const { brief: loadedBrief } = useProblemBrief(item, NO_INPUTS, access.read && seen);
  // The page's memory scene renames and extends the brief (Recognize it, Invariant,
  // Watch out…) for viewers who may practise; the card shows the same brief.
  const { memory } = useProblemStudioMemory(item, access.read && allowSolution && seen);
  const brief = useMemo(
    () =>
      loadedBrief
        ? enrichProblemBriefWithMemory(loadedBrief, allowSolution ? memory : undefined)
        : loadedBrief,
    [loadedBrief, memory, allowSolution],
  );
  const [view, setView] = useSharedNoteMeta<ProblemView>(
    note,
    board,
    'view',
    'brief',
    isProblemView,
  );
  const blind = note.meta.blind === true || candidatePolicy(env).hideHints;
  const caseCount = brief?.cases.length ?? 0;

  if (!access.read) {
    const Icon = access.reason === 'sign-in' ? LogInIcon : SparklesIcon;
    return (
      <div className="idea-problem__face">
        <p className="idea-problem__locked" data-lock={access.reason}>
          <Icon size={11} aria-hidden />
          <span>{lockedLine(access.reason ?? 'plan', 'problem', access.pending)}</span>
        </p>
        <ProblemNotes note={note} board={board} />
      </div>
    );
  }

  let face: ReactNode;
  if (view === 'cases') face = <CasesFace note={note} board={board} brief={brief} />;
  else if (view === 'notes') face = <ProblemNotes note={note} board={board} />;
  else if (view === 'page')
    face = <PageFace item={item} note={note} board={board} brief={brief} blind={blind} />;
  else face = <BriefFace item={item} note={note} brief={brief} blind={blind} />;

  // Zoomed out the card is the face alone: no tabs to aim at, no spread row
  // scanning the board on every edit.
  if (far) return <>{face}</>;

  /** Arrow keys, Home and End move between the faces (roving tab stop). */
  const onTabKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const at = PROBLEM_VIEWS.indexOf(view);
    const next =
      event.key === 'ArrowRight'
        ? (at + 1) % PROBLEM_VIEWS.length
        : event.key === 'ArrowLeft'
          ? (at - 1 + PROBLEM_VIEWS.length) % PROBLEM_VIEWS.length
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? PROBLEM_VIEWS.length - 1
              : -1;
    if (next < 0) return;
    event.preventDefault();
    event.stopPropagation();
    setView(PROBLEM_VIEWS[next]!);
    event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus();
  };

  return (
    <>
      <div
        className="idea-problem__tabs"
        role="tablist"
        aria-label="Problem page"
        onKeyDown={onTabKey}
      >
        {PROBLEM_VIEWS.map((entry) => (
          <button
            key={entry}
            type="button"
            role="tab"
            aria-selected={view === entry}
            tabIndex={view === entry ? 0 : -1}
            className="idea-problem__tab"
            onClick={(event) => {
              event.stopPropagation();
              setView(entry);
            }}
          >
            {PROBLEM_VIEW_LABEL[entry]}
            {entry === 'cases' && caseCount ? (
              <small className="idea-problem__tab-count">{caseCount}</small>
            ) : null}
            {entry === 'notes' && note.body.trim() ? (
              <i className="idea-problem__tab-dot" aria-label="has notes" />
            ) : null}
          </button>
        ))}
      </div>
      {face}
      <SpreadRow
        item={item}
        note={note}
        board={board}
        env={env}
        allowSolution={allowSolution}
        seen={seen}
      />
    </>
  );
}

function ProblemBody(props: IdeaNodeBodyProps) {
  const { note, board, editing, far } = props;
  const item = useCatalogItem(note.referenceId);
  if (editing && board.canEdit)
    return (
      <IdeaNotesEditor
        {...props}
        block="idea-problem"
        label="Team notes"
        placeholder="Approach, constraints, complexity, who drives…"
      />
    );
  return (
    <div
      className="idea-problem"
      data-testid={`idea-problem-card-${note.referenceId || note.id}`}
      data-far={far || undefined}
    >
      {item ? (
        <ProblemFace {...props} item={item} />
      ) : (
        <>
          <p className="idea-problem__statement idea-problem__statement--empty">
            {note.referenceId ? 'Not in this catalog.' : 'This card is not tied to a problem.'}
          </p>
          <ProblemNotes note={note} board={board} />
        </>
      )}
    </div>
  );
}

function ProblemBadge({ note }: IdeaNodeBodyProps) {
  const item = useCatalogItem(note.referenceId);
  const level = problemLevel(item?.difficulty);
  // The badge re-renders with the body on every board edit; the evidence lookup need not.
  const { shown, more } = useMemo(() => problemCompanies(item), [item]);
  const solved = solvedLabel(note);
  const solvedAt = isNumber(note.meta.solvedAt) ? new Date(note.meta.solvedAt) : null;
  return (
    <>
      {solved ? (
        <span
          className="idea-node__chip idea-node__chip--good idea-problem__solved"
          title={solvedAt ? `Solved ${solvedAt.toLocaleString()}` : 'Solved'}
        >
          <CircleCheckIcon size={10} aria-hidden /> {solved}
        </span>
      ) : null}
      {level ? (
        <span
          className={`idea-node__chip idea-node__chip--${PROBLEM_LEVEL_TONE[level]}`}
          title={`Difficulty: ${PROBLEM_LEVEL_LABEL[level]}`}
        >
          {PROBLEM_LEVEL_LABEL[level]}
        </span>
      ) : null}
      {shown.length ? (
        <span
          className="idea-problem__companies"
          role="img"
          aria-label={`Community-reported at ${shown.map((company) => company.name).join(', ')}${more ? ` and ${more} more` : ''}`}
          title={`Community-reported at ${shown.map((company) => company.name).join(', ')}${more ? ` +${more}` : ''}`}
        >
          {shown.map((company) => (
            <CompanyAvatar key={company.id} company={company} size="sm" />
          ))}
          {more ? <small>+{more}</small> : null}
        </span>
      ) : null}
    </>
  );
}

function ProblemCaseSetting({ item, note, board }: IdeaNodeBodyProps & { item: Item }) {
  const access = useAppEntityAccess({ type: 'catalog', itemId: item.id });
  const { brief } = useProblemBrief(item, NO_INPUTS, access.read);
  const [wanted, setCase] = useSharedNoteMeta(note, board, 'case', 0, isNumber);
  const cases = brief?.cases ?? [];
  const index = Math.max(0, Math.min(cases.length - 1, Math.round(wanted)));
  return (
    <SettingsRow
      label="Example case"
      hint={
        !access.read
          ? 'Locked for this viewer'
          : brief === undefined
            ? 'Loading the cases…'
            : cases.length
              ? 'The test case the Cases face shows'
              : 'No test cases on this problem yet'
      }
    >
      {cases.length ? (
        <SettingsSelect
          label="Example case"
          value={String(index)}
          options={cases.map((entry, at) => ({
            value: String(at),
            label: entry.label || `Example ${at + 1}`,
          }))}
          disabled={!board.canEdit || cases.length < 2}
          onChange={(next) => setCase(Number(next))}
        />
      ) : null}
    </SettingsRow>
  );
}

function ProblemSettings(props: IdeaNodeBodyProps) {
  const { note, board, env } = props;
  const item = useCatalogItem(note.referenceId);
  const canEdit = board.canEdit;
  const hintsForced = candidatePolicy(env).hideHints;
  const level = problemLevel(item?.difficulty);
  const [view, setView] = useSharedNoteMeta<ProblemView>(
    note,
    board,
    'view',
    'brief',
    isProblemView,
  );
  const solved = solvedLabel(note);
  const setMeta = (patch: Record<string, number | boolean | null>) => {
    board.checkpoint();
    board.setNoteMeta(note.id, patch);
  };
  return (
    <>
      <SettingsRow label="Face" hint="What the card shows the room">
        <SettingsSegmented
          label="Face"
          value={view}
          options={PROBLEM_VIEWS.map((entry) => ({
            value: entry,
            label: PROBLEM_VIEW_LABEL[entry],
          }))}
          disabled={!canEdit}
          onChange={setView}
        />
      </SettingsRow>
      <SettingsRow
        label="Blind mode"
        hint={
          hintsForced
            ? 'The host hides pattern hints in this room'
            : 'Hide the tags and the brief points that give the approach away'
        }
      >
        <SettingsSwitch
          label="Blind mode"
          checked={note.meta.blind === true || hintsForced}
          disabled={!canEdit || !note.referenceId || hintsForced}
          onChange={(on) => setMeta({ blind: on ? true : null })}
        />
      </SettingsRow>
      <SettingsRow
        label="Timed attempt"
        hint={`Minutes on the stage timer (${timedAttemptMinutes(level)} for ${level ? PROBLEM_LEVEL_LABEL[level].toLowerCase() : 'this problem'})`}
      >
        <SettingsNumber
          label="Timed attempt minutes"
          value={problemAttemptMinutes(note, level)}
          min={ATTEMPT_MINUTES_MIN}
          max={ATTEMPT_MINUTES_MAX}
          disabled={!canEdit}
          onCommit={(next) => setMeta({ timedMinutes: next })}
        />
      </SettingsRow>
      {item ? <ProblemCaseSetting {...props} item={item} /> : null}
      <SettingsRow label="Solved" hint={solved ?? 'Mark it once the room has a working answer'}>
        <SettingsSwitch
          label="Solved"
          checked={note.status === 'done'}
          disabled={!canEdit}
          onChange={(on) => setSolved(note, board, env, on, problemTitle(note, item?.title))}
        />
      </SettingsRow>
    </>
  );
}

export const PROBLEM_NODE: IdeaNodeKindModule = {
  kind: 'problem',
  label: 'Problem',
  icon: BookOpenTextIcon,
  size: { width: 360, height: 300 },
  minSize: { width: 240, height: 150 },
  Body: ProblemBody,
  Badge: ProblemBadge,
  Settings: ProblemSettings,
  actions: problemActions,
  edit: 'inline',
  href: problemStudioUrl,
  summary: (note) => {
    const item = note.referenceId ? getLiveCatalog().getItem(note.referenceId) : undefined;
    const level = problemLevel(item?.difficulty);
    return [
      level ? PROBLEM_LEVEL_LABEL[level] : '',
      problemBlurb(item),
      note.body.trim() ? `Notes: ${note.body.trim()}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  },
  skin: () => 'notebook',
};
