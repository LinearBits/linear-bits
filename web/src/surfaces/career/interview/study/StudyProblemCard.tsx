import { memo, useEffect, useState } from 'react';
import { isImeComposing } from '@/lib/utils/keyboard';
import {
  ArrowUpRightIcon,
  BookOpenTextIcon,
  ChevronRightIcon,
  CornerDownRightIcon,
  HandIcon,
  MessageCircleIcon,
  PlusIcon,
  SparklesIcon,
  StarIcon,
  XIcon,
} from 'lucide-react';
import { useLiveCatalog } from '@/content/catalogStore';
import { useSimilarProblems } from '@/content/similarProblems';
import type { SimilarProblem } from '@/content/similarProblems';
import { hasMemoryRoomSpecIdentity } from '@/content/memoryRoomSpecIdentities';
import { pagePath } from '@/lib/navigation/appRoute';
import { PROBLEM_DND_KEY } from '@/lib/dnd/problemDnD';
import { setPendingCanvasAddition } from '@/store/canvas/pendingProblemDrop';
import type { StudyProblem } from './studyBoardDocument';
import type { StudyBoardApi } from './useStudyBoardDocument';
import { studyBoardViewEqual } from './studyBoardViews';
import { studyProblemBlurb } from './studyCatalog';
import { SharedTextarea } from './SharedTextarea';
import { StudyConfirmRemove } from './StudyConfirmRemove';

const STATUS_OPTIONS: { value: StudyProblem['status']; label: string }[] = [
  { value: 'queued', label: 'To do' },
  { value: 'working', label: 'Working' },
  { value: 'solved', label: 'Solved' },
];

interface StudyProblemCardProps {
  problem: StudyProblem;
  index: number;
  board: StudyBoardApi;
  self: string;
  teammateListId: string;
  /** Ids already on the shelf, so related picks skip them (kept stable while the set is). */
  shelfIds: ReadonlySet<string>;
  onDiscuss: (problemId: string) => void;
  onMakeCard: (problemId: string) => void;
}

/**
 * A problem re-renders when it, the focus or this seat's say changed — not
 * when a teammate edits another problem's notes or anything else on the board.
 */
export const StudyProblemCard = memo(
  StudyProblemCardView,
  studyBoardViewEqual<StudyProblemCardProps>(['focusId', 'reactor', 'canEdit']),
);

function StudyProblemCardView({
  problem,
  index,
  board,
  self,
  teammateListId,
  shelfIds,
  onDiscuss,
  onMakeCard,
}: StudyProblemCardProps) {
  const catalog = useLiveCatalog();
  const item = catalog.getItem(problem.id);
  const [open, setOpen] = useState(problem.priority === 'focus' || problem.status === 'working');
  const hasRoom = hasMemoryRoomSpecIdentity(problem.id, item?.pluginId);
  const focused = board.focusId === problem.id;
  // A claim is this seat's by id: by name, two unnamed "Teammate"s (or two
  // Alexes) each saw the other's claim as theirs and one click released it.
  const mine = !!problem.assigneeId && problem.assigneeId === board.reactor.id;
  const blurb = studyProblemBlurb(item, problem.notes);

  return (
    <article
      className="study-problem"
      data-status={problem.status}
      data-focus={focused || undefined}
      draggable
      onDragStart={(event) => {
        event.dataTransfer.setData(PROBLEM_DND_KEY, problem.id);
        event.dataTransfer.setData('text/plain', problem.title);
        event.dataTransfer.setData(
          'application/json',
          JSON.stringify({
            type: 'note',
            kind: 'problem',
            title: problem.title,
            referenceId: problem.id,
            color: 'sky',
            width: 380,
            height: 260,
          }),
        );
        event.dataTransfer.effectAllowed = 'copyMove';
      }}
    >
      <div className="study-problem__number">{String(index + 1).padStart(2, '0')}</div>
      <div className="study-problem__body">
        <span>
          {problem.difficulty}
          {item?.estimatedMinutes ? ` · ${item.estimatedMinutes} min` : ''} · Shared by{' '}
          {problem.author}
          {focused ? ' · Now' : ''}
        </span>
        <h4>{problem.title}</h4>
        {item?.tags.length ? (
          <div className="study-problem__tags" aria-label="Patterns">
            {item.tags.slice(0, 4).map((tag) => (
              <span key={tag}>{tag}</span>
            ))}
          </div>
        ) : null}
        {blurb ? <p className="study-problem__blurb">{blurb}</p> : null}
        <div className="study-problem__workflow">
          <fieldset className="study-edit-group" disabled={!board.canEdit}>
            <label>
              <span>Status</span>
              <select
                value={problem.status}
                onChange={(event) =>
                  board.updateProblem(problem.id, {
                    status: event.target.value as StudyProblem['status'],
                  })
                }
                aria-label={`Status for ${problem.title}`}
              >
                {STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>Owner</span>
              <OwnerField
                problem={problem}
                listId={teammateListId}
                onCommit={(assignee) => board.updateProblem(problem.id, { assignee })}
              />
            </label>
            <button
              tabIndex={0}
              type="button"
              className="study-problem__priority"
              aria-pressed={problem.priority === 'focus'}
              onClick={() =>
                board.updateProblem(problem.id, {
                  priority: problem.priority === 'focus' ? 'normal' : 'focus',
                })
              }
              aria-label={`${problem.priority === 'focus' ? 'Remove focus from' : 'Mark focus for'} ${problem.title}`}
            >
              <StarIcon size={14} /> Focus
            </button>
            <button
              tabIndex={0}
              type="button"
              className="study-problem__claim"
              aria-pressed={mine}
              onClick={() =>
                board.updateProblem(problem.id, {
                  assignee: mine ? '' : self,
                  assigneeId: mine ? '' : board.reactor.id,
                  status: mine
                    ? problem.status
                    : problem.status === 'queued'
                      ? 'working'
                      : problem.status,
                })
              }
            >
              <HandIcon size={14} /> {mine ? 'You have it' : "I'll take this"}
            </button>
          </fieldset>
        </div>
        <div className="study-problem__actions">
          <a
            href={`${pagePath('workspace')}?item=${encodeURIComponent(problem.id)}&focus=problem`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Solve <ArrowUpRightIcon size={13} />
          </a>
          {/* A seat that cannot add cards (view, or comment) has a board that
              never takes the queued card: a later editable board would. */}
          {board.canEdit ? (
            <button
              tabIndex={0}
              type="button"
              onClick={() =>
                setPendingCanvasAddition({
                  kind: 'problem',
                  id: problem.id,
                  title: problem.title,
                  target: 'ideas',
                })
              }
            >
              Place on board <CornerDownRightIcon size={13} />
            </button>
          ) : null}
          <button tabIndex={0} type="button" onClick={() => onDiscuss(problem.id)}>
            Discuss <MessageCircleIcon size={13} />
          </button>
          {board.canEdit ? (
            <button tabIndex={0} type="button" onClick={() => onMakeCard(problem.id)}>
              Card <BookOpenTextIcon size={13} />
            </button>
          ) : null}
          {hasRoom ? (
            <a
              href={`${pagePath('learn-memory')}/rooms#p/${encodeURIComponent(problem.id)}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              Memory room <SparklesIcon size={13} />
            </a>
          ) : null}
          {board.canEdit ? (
            <button
              tabIndex={0}
              type="button"
              aria-pressed={focused}
              onClick={() => board.setFocus(focused ? '' : problem.id)}
            >
              {focused ? 'Clear now' : 'Set as now'}
            </button>
          ) : null}
        </div>
        <button
          tabIndex={0}
          type="button"
          className="study-problem__more"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? 'Hide notes' : 'Notes and related'} <ChevronRightIcon size={14} />
        </button>
        {open ? (
          <div className="study-problem__detail">
            <label>
              Shared notes
              <SharedTextarea
                value={problem.notes}
                onCommit={(next) => board.updateProblemNotes(problem.id, next)}
                readOnly={!board.canEdit}
                maxLength={2000}
                placeholder="Approaches, edge cases, or what the group got stuck on…"
                aria-label={`Notes for ${problem.title}`}
              />
            </label>
            <StudyRelatedProblems
              problem={problem}
              itemPluginId={item?.pluginId}
              board={board}
              shelfIds={shelfIds}
            />
          </div>
        ) : null}
      </div>
      {board.canEdit ? (
        <StudyConfirmRemove
          className="study-problem__remove"
          label={`Remove ${problem.title} from board`}
          onConfirm={() => board.removeProblem(problem.id)}
        >
          <XIcon size={14} />
        </StudyConfirmRemove>
      ) : null}
    </article>
  );
}

function OwnerField({
  problem,
  listId,
  onCommit,
}: {
  problem: StudyProblem;
  listId: string;
  onCommit: (assignee: string) => void;
}) {
  const [draft, setDraft] = useState(problem.assignee);
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    if (!editing) setDraft(problem.assignee);
  }, [editing, problem.assignee]);
  const commit = () => {
    setEditing(false);
    if (draft.trim() !== problem.assignee) onCommit(draft);
  };
  return (
    <input
      value={draft}
      list={listId}
      onChange={(event) => setDraft(event.target.value)}
      onFocus={() => setEditing(true)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && !isImeComposing(event)) event.currentTarget.blur();
      }}
      maxLength={80}
      placeholder="Anyone"
      aria-label={`Owner for ${problem.title}`}
    />
  );
}

function StudyRelatedProblems({
  problem,
  itemPluginId,
  board,
  shelfIds,
}: {
  problem: StudyProblem;
  itemPluginId?: string | undefined;
  board: StudyBoardApi;
  shelfIds: ReadonlySet<string>;
}) {
  const similar = useSimilarProblems({ id: problem.id, pluginId: itemPluginId }, 3);
  const rows = similar.filter((row: SimilarProblem) => !shelfIds.has(row.itemId));
  // Each entry adds the problem to the shelf: nothing to offer a seat that only looks.
  if (!rows.length || !board.canEdit) return null;
  return (
    <div className="study-problem__related">
      <span>Related in the catalog</span>
      {rows.map((row: SimilarProblem) => (
        <button
          tabIndex={0}
          key={row.itemId}
          type="button"
          onClick={() =>
            board.addProblem({
              id: row.itemId,
              title: row.title,
              difficulty: row.difficulty ?? 'Problem',
            })
          }
        >
          <PlusIcon size={13} /> {row.title}
          <small>{row.relationLabel}</small>
        </button>
      ))}
    </div>
  );
}
