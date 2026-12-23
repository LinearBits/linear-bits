import { memo, useState, type FormEvent } from 'react';
import { CheckIcon, ClipboardListIcon, PlusIcon, SparklesIcon } from 'lucide-react';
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
      <label className="study-overview__brief">
        <span>Shared brief</span>
        <SharedTextarea
          value={board.brief}
          onCommit={board.updateBrief}
          readOnly={!board.canEdit}
          maxLength={2000}
          placeholder="What is the goal of this session? Add context, links, or a question to explore."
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
            placeholder="Add a step to the agenda"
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
