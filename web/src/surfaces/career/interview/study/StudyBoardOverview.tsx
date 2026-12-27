import { memo, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  BookmarkPlusIcon,
  CheckIcon,
  ClipboardListIcon,
  LayoutTemplateIcon,
  PlusIcon,
  SparklesIcon,
} from 'lucide-react';
import { useToast } from '@linearbits/shared/ui/toast';
import { Btn } from '@linearbits/design/ui/formControls';
import type { StudyBoardApi } from './useStudyBoardDocument';
import { studyBoardViewEqual } from './studyBoardViews';
import {
  agendaSeedsFromProblems,
  studyBoardStats,
  studyNextProblem,
  studyNowProblem,
} from './studyBoardSelectors';
import { StudyBoardEmpty } from './StudyBoardEmpty';
import { SharedTextarea } from './SharedTextarea';
import { StudyConfirmRemove } from './StudyConfirmRemove';
import { lazyTemplates } from '../templates/lazyTemplates';
import type { TemplatesMode } from '../templates/RowTemplates';
import type { StudyPlan } from './StudyPlanDialog';

const StudyPlanDialog = lazyTemplates(() =>
  import('./StudyPlanDialog').then((module) => module.StudyPlanDialog),
);

const MAX_BRIEF = 2000;

interface StudyBoardOverviewProps {
  board: StudyBoardApi;
  onOpenProblems?: (problemId?: string) => void;
}

/** Re-renders for the plan (brief, agenda, now/next) — not for posts, cards or reactions. */
export const StudyBoardOverview = memo(
  StudyBoardOverviewView,
  studyBoardViewEqual<StudyBoardOverviewProps>([
    'brief',
    'agenda',
    'problems',
    'focusId',
    'canEdit',
  ]),
);

function StudyBoardOverviewView({ board, onOpenProblems }: StudyBoardOverviewProps) {
  const [draft, setDraft] = useState('');
  const stats = studyBoardStats(board);
  const now = studyNowProblem(board);
  const next = studyNextProblem(board);
  const seeds = agendaSeedsFromProblems(board.problems, board.agenda);
  const { push } = useToast();
  const [browsing, setBrowsing] = useState<TemplatesMode | null>(null);
  const planContext = useMemo(() => ({ problem: now?.title }), [now?.title]);
  // Undo runs later, on whatever the board holds by then.
  const latest = useRef(board);
  latest.current = board;

  const addPlan = ({ goal, steps }: StudyPlan, title: string) => {
    const before = board.brief;
    const next = before.trim() ? `${before.trimEnd()}\n\n${goal}` : goal;
    const wantsGoal = goal !== '' && !before.includes(goal);
    const writesGoal = wantsGoal && next.length <= MAX_BRIEF;
    if (writesGoal) board.updateBrief(next);
    const added = board.addAgendaItems(steps) ?? [];
    const noRoom = wantsGoal && !writesGoal ? 'The brief has no room for its goal.' : '';
    // The board has already said it when the agenda is full.
    if (!writesGoal && added.length === 0) {
      if (noRoom) push(`Did not add “${title}”. ${noRoom}`, 'bad');
      return;
    }
    const what =
      added.length < steps.length
        ? `Added ${added.length} of ${steps.length} steps from “${title}”`
        : `Added “${title}”`;
    push(noRoom ? `${what}. ${noRoom}` : what, noRoom ? 'info' : 'good', {
      label: 'Undo',
      onClick: () => {
        const current = latest.current;
        for (const id of added) current.removeAgendaItem(id);
        // Someone may have built on the goal since; their words stay.
        if (writesGoal && current.brief === next) current.updateBrief(before);
      },
    });
  };

  const addItem = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draft.trim()) return;
    // A refused step (the agenda is full) keeps what was typed.
    if (!board.addAgendaItem(draft)) return;
    setDraft('');
  };

  return (
    <section className="study-workspace__section study-overview" aria-label="Board plan">
      <div className="study-workspace__section-head">
        <div>
          <span>00 / Session plan</span>
          <h3>Know what you are here to solve</h3>
        </div>
        <ClipboardListIcon size={19} />
      </div>
      <div className="study-overview__metrics" aria-label="Board progress">
        <div>
          <strong>
            {stats.solved}/{stats.problems}
          </strong>
          <span>Problems solved</span>
        </div>
        <div>
          <strong>
            {stats.agendaDone}/{stats.agenda}
          </strong>
          <span>Agenda done</span>
        </div>
        <div>
          <strong>{stats.working}</strong>
          <span>In flight</span>
        </div>
      </div>
      {now || next || seeds.length ? (
        <div className="study-overview__now">
          {now ? (
            <button tabIndex={0} type="button" onClick={() => onOpenProblems?.(now.id)}>
              <span>Now</span>
              <strong>{now.title}</strong>
              <small>
                {now.assignee || 'Unclaimed'} · {now.status === 'working' ? 'Working' : 'Queued'}
              </small>
            </button>
          ) : null}
          {next ? (
            <button tabIndex={0} type="button" onClick={() => onOpenProblems?.(next.id)}>
              <span>Up next</span>
              <strong>{next.title}</strong>
              <small>{next.assignee || 'Anyone can take this'}</small>
            </button>
          ) : null}
          {seeds.length && board.canEdit ? (
            <button
              tabIndex={0}
              type="button"
              className="study-overview__seed"
              onClick={() =>
                board.addAgendaItems
                  ? board.addAgendaItems(seeds)
                  : seeds.forEach((text) => board.addAgendaItem(text))
              }
            >
              <SparklesIcon size={14} /> Turn the shelf into an agenda
              <small>
                {seeds.length} step{seeds.length === 1 ? '' : 's'}
              </small>
            </button>
          ) : null}
        </div>
      ) : null}
      {board.canEdit ? (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <Btn
            onClick={() => setBrowsing('browse')}
            icon={<LayoutTemplateIcon aria-hidden="true" className="size-3.5" />}
          >
            Start from a plan
          </Btn>
          {board.agenda.length > 0 ? (
            <Btn
              variant="quiet"
              onClick={() => setBrowsing('save')}
              icon={<BookmarkPlusIcon aria-hidden="true" className="size-3.5" />}
            >
              Save this plan
            </Btn>
          ) : null}
        </div>
      ) : null}
      <StudyPlanDialog
        mode={browsing}
        context={planContext}
        current={{ goal: board.brief, steps: board.agenda.map((item) => item.text) }}
        onUse={addPlan}
        onClose={() => setBrowsing(null)}
      />
      <label className="study-overview__brief">
        <span>Shared brief</span>
        <SharedTextarea
          value={board.brief}
          onCommit={board.updateBrief}
          readOnly={!board.canEdit}
          maxLength={MAX_BRIEF}
          placeholder="By the end, each of us can write a sliding window from memory."
          aria-label="Shared study board brief"
        />
      </label>
      <div className="study-overview__agenda-head">
        <div>
          <span>Group agenda</span>
          <p>Tick off each step as you work together.</p>
        </div>
        <small>
          {stats.agendaDone} of {stats.agenda} done
        </small>
      </div>
      {board.agenda.length ? (
        <ul className="study-overview__agenda">
          {board.agenda.map((item) => (
            <li key={item.id} className={item.done ? 'is-done' : ''}>
              <label>
                <input
                  type="checkbox"
                  checked={item.done}
                  disabled={!board.canEdit}
                  onChange={(event) => board.setAgendaDone(item.id, event.target.checked)}
                />
                <span className="study-overview__check">
                  <CheckIcon size={12} />
                </span>
                <span>{item.text}</span>
              </label>
              {board.canEdit ? (
                <StudyConfirmRemove
                  label={`Remove ${item.text}`}
                  onConfirm={() => board.removeAgendaItem(item.id)}
                />
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <StudyBoardEmpty
          icon={ClipboardListIcon}
          title="Plan the session together"
          body="Add a few steps so everyone knows where to start and when you are done."
        />
      )}
      {board.canEdit ? (
        <form className="study-overview__add" onSubmit={addItem}>
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            maxLength={200}
            placeholder="Solve Two Sum without notes"
            aria-label="New agenda item"
          />
          <button tabIndex={0} type="submit" disabled={!draft.trim()}>
            <PlusIcon size={15} /> Add
          </button>
        </form>
      ) : null}
    </section>
  );
}
