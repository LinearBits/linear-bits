import { useMemo, useRef, type KeyboardEvent } from 'react';
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckCircle2Icon,
  CircleIcon,
  CircleDotIcon,
  ListChecksIcon,
  LockIcon,
  LogOutIcon,
  ShuffleIcon,
  Undo2Icon,
} from 'lucide-react';
import { DifficultyChip, Meter } from '@linearbits/design/components';
import { useCatalog } from '@/content/catalogLive';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { isUnknownCatalogItem } from '@/store/navigation/shareState';
import {
  clearGalleryPagerSession,
  type GalleryPagerSession,
} from '@/store/study/galleryPagerSession';
import { usePlanScope } from '@/store/study/planRunSignal';
import { useWorkspaceNavigation } from '@/store/workspace';
import { useCatalogItemVerdict } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { PracticeDetailSheet } from './PracticeDetailSheet';
import { planItemFallbackTitle } from './planItemLabel';
import { requestPlanOpen } from './planOpenRequest';
import { requestPlanProblemAccess } from './planProblemAccessRequest';
import { nextIncompleteIndex } from './planRunAdvance';
import { setPracticeShuffled, setPracticeTodoOnly } from './practicePagerScope';
import './practice-runner.css';

type PracticeSequence = Pick<
  GalleryPagerSession,
  'planId' | 'itemIds' | 'filterDescription' | 'scope' | 'shuffled' | 'todoOnly'
>;

export function PracticeSetNavigator({
  session,
  activeItemId,
  run,
  onOpen,
  onClose,
}: {
  session: PracticeSequence;
  activeItemId: string | undefined;
  run?: { completed: ReadonlySet<string>; unreachable: ReadonlySet<string>; stop: () => void };
  onOpen: (itemId: string) => void;
  onClose: (options?: { restoreFocus?: boolean }) => void;
}) {
  const { catalog } = useCatalog();
  const runtime = useAppRuntime();
  const { enterPlans, navigateToAppUrl } = useWorkspaceNavigation();
  const lockVerdictFor = useCatalogItemVerdict();
  const plan = usePlanScope();
  const listRef = useRef<HTMLUListElement>(null);
  const planLoaded = Boolean(session.planId) && plan.planId === session.planId;
  const completed = run?.completed ?? (planLoaded ? plan.completed : null);
  const title = session.filterDescription || 'Practice set';
  const rows = useMemo(
    () =>
      session.itemIds.map((id) => {
        const item = catalog.getItem(id);
        const verdict = lockVerdictFor(id);
        return {
          id,
          title: item?.title ?? planItemFallbackTitle(id),
          difficulty: item?.difficulty,
          done: completed?.has(id) ?? false,
          locked: Boolean(
            run?.unreachable.has(id) ||
            !item ||
            verdict.locked ||
            verdict.reason ||
            isUnknownCatalogItem(id),
          ),
          reason: verdict.reason,
        };
      }),
    [catalog, completed, lockVerdictFor, run?.unreachable, session.itemIds],
  );
  const currentIndex = rows.findIndex((row) => row.id === activeItemId);
  const doneCount = rows.filter((row) => row.done).length;
  const unreachable = useMemo(
    () => new Set(rows.filter((row) => row.locked).map((row) => row.id)),
    [rows],
  );
  const nextIndex = completed
    ? nextIncompleteIndex(session.itemIds, completed, currentIndex, unreachable)
    : null;
  const nextTodo = nextIndex !== null && nextIndex !== currentIndex ? rows[nextIndex] : undefined;
  const returnUrl =
    session.scope && /^\/learn\/plans(?:\?|$)/.test(session.scope) ? session.scope : null;

  function moveFocus(event: KeyboardEvent<HTMLUListElement>) {
    const items = Array.from(
      listRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [],
    );
    const index = items.indexOf(document.activeElement as HTMLElement);
    if (index === -1) return;
    const target =
      event.key === 'ArrowDown'
        ? Math.min(items.length - 1, index + 1)
        : event.key === 'ArrowUp'
          ? Math.max(0, index - 1)
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? items.length - 1
              : -1;
    if (target < 0) return;
    event.preventDefault();
    event.stopPropagation();
    items[target]?.focus();
  }

  function backToCollection() {
    onClose({ restoreFocus: false });
    if (session.planId) {
      run?.stop();
      requestPlanOpen(session.planId);
      enterPlans();
    } else if (returnUrl) navigateToAppUrl(returnUrl);
    else enterPlans();
  }

  const footer = (
    <div className="practice-queue__footer">
      <button type="button" tabIndex={0} onClick={backToCollection}>
        <ArrowLeftIcon aria-hidden="true" />
        {session.planId ? 'Back to plan' : 'Back to collection'}
      </button>
      {!run && (
        <button
          type="button"
          tabIndex={0}
          onClick={() => {
            clearGalleryPagerSession(runtime);
            onClose({ restoreFocus: true });
          }}
        >
          <LogOutIcon aria-hidden="true" /> Leave set
        </button>
      )}
    </div>
  );

  return (
    <PracticeDetailSheet
      title={title}
      onClose={() => onClose({ restoreFocus: true })}
      footer={footer}
      initialFocusSelector={'[role="menuitem"][tabindex="0"]'}
    >
      <div className="practice-queue" data-testid="practice-set-navigator" data-pager-keys-off="">
        <div className="practice-queue__summary">
          <strong>Problem queue</strong>
          <span>{completed ? `${doneCount}/${rows.length} done` : `${rows.length} problems`}</span>
        </div>
        {completed && (
          <Meter
            value={doneCount}
            max={Math.max(rows.length, 1)}
            tone={doneCount === rows.length ? 'good' : 'accent'}
            label="Practice set progress"
            height={4}
          />
        )}
        {(session.planId || nextTodo) && (
          <div className="practice-queue__options">
            {!run && session.planId && (
              <>
                <button
                  type="button"
                  tabIndex={0}
                  aria-pressed={Boolean(session.todoOnly)}
                  disabled={!planLoaded && !session.todoOnly}
                  title="Page through unfinished problems"
                  onClick={() => setPracticeTodoOnly(!session.todoOnly)}
                >
                  <ListChecksIcon aria-hidden="true" /> Skip done
                </button>
                <button
                  type="button"
                  tabIndex={0}
                  aria-pressed={Boolean(session.shuffled)}
                  disabled={!planLoaded}
                  onClick={() => {
                    const members = new Set(session.itemIds);
                    const order = plan.itemIds.filter((id) => members.has(id));
                    setPracticeShuffled(!session.shuffled, order.length ? order : session.itemIds);
                  }}
                >
                  {session.shuffled ? (
                    <Undo2Icon aria-hidden="true" />
                  ) : (
                    <ShuffleIcon aria-hidden="true" />
                  )}
                  {session.shuffled ? 'Plan order' : 'Shuffle'}
                </button>
              </>
            )}
            {completed && (
              <button
                type="button"
                tabIndex={0}
                disabled={!nextTodo}
                onClick={() => nextTodo && onOpen(nextTodo.id)}
              >
                Next to do <ArrowRightIcon aria-hidden="true" />
              </button>
            )}
          </div>
        )}
        <ul
          ref={listRef}
          role="menu"
          aria-label={`Problems in ${title}`}
          onKeyDown={moveFocus}
          className="practice-queue__list"
        >
          {rows.map((row, position) => {
            const current = position === currentIndex;
            const Icon = row.locked
              ? LockIcon
              : row.done
                ? CheckCircle2Icon
                : current
                  ? CircleDotIcon
                  : CircleIcon;
            return (
              <li key={row.id} role="none">
                <button
                  type="button"
                  role="menuitem"
                  tabIndex={position === Math.max(currentIndex, 0) ? 0 : -1}
                  aria-current={current ? 'true' : undefined}
                  aria-label={`${position + 1}. ${row.title}${row.done ? ', done' : ''}${row.locked ? ', locked' : ''}${current ? ', open now' : ''}`}
                  onClick={() => {
                    if (current) return onClose({ restoreFocus: true });
                    if (!run && row.locked) {
                      onClose({ restoreFocus: false });
                      requestPlanProblemAccess(row.id, row.reason ?? 'plan', runtime);
                    } else onOpen(row.id);
                  }}
                >
                  <span className="practice-queue__number">
                    {String(position + 1).padStart(2, '0')}
                  </span>
                  <span className="practice-queue__name">{row.title}</span>
                  {row.difficulty && <DifficultyChip difficulty={row.difficulty} />}
                  <Icon aria-hidden="true" className={row.done ? 'text-good' : ''} />
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </PracticeDetailSheet>
  );
}
