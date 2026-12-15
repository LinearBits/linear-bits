import { useCallback, useRef, useState } from 'react';
import {
  BookOpenText,
  Check,
  ClipboardList,
  Download,
  MessageCircle,
  PanelRightClose,
  PanelRightOpen,
  Pin,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { useAuthOptional } from '@/platform/session/authContext';
import { useCanvasCollab } from '@/surfaces/collaboration/collab/CanvasCollabProvider';
import { collabLiveStatus } from '@/surfaces/collaboration/collab/collabLiveStatus';
import { peerAuthorId } from '@/surfaces/collaboration/collab/state/useCommentState';
import { isYjsTransportEnabled } from '@/surfaces/collaboration/collab/yjs/yjsConfig';
import { AdmissionRoster } from '../console/AdmissionRoster';
import { BoardParticipantList } from '../board/BoardParticipantList';
import { downloadBlob } from '../board/ideaBoardExport';
import { useStudyBoardDocument } from './useStudyBoardDocument';
import { buildStudyBoardMarkdown } from './studyBoardSelectors';
import { StudyBoardOverview } from './StudyBoardOverview';
import { StudyProblemShelf } from './StudyProblemShelf';
import { StudyMemoryDeck } from './StudyMemoryDeck';
import { StudyDiscussion } from './StudyDiscussion';
import { StudySessionPulse } from './StudySessionPulse';
import './study-board-features.css';

type Tab = 'overview' | 'problems' | 'memory' | 'discussion';
const TABS: { id: Tab; label: string; icon: typeof BookOpenText }[] = [
  { id: 'overview', label: 'Plan', icon: ClipboardList },
  { id: 'problems', label: 'Problems', icon: BookOpenText },
  { id: 'memory', label: 'Memory', icon: Sparkles },
  { id: 'discussion', label: 'Discuss', icon: MessageCircle },
];

export function StudyBoardWorkspace({
  open = true,
  pinned = false,
  onToggle,
  onPinToggle,
}: {
  open?: boolean;
  pinned?: boolean;
  onToggle?: () => void;
  onPinToggle?: () => void;
} = {}) {
  const collab = useCanvasCollab();
  const author = collab.self?.name || 'Teammate';
  // Reactions are keyed by who, not by name. An account is the same person on
  // every reload and device; without one, this connection's peer id is.
  const auth = useAuthOptional();
  const accountId = auth && !auth.isAnonymous ? (auth.profile?.id ?? auth.userId) : null;
  const board = useStudyBoardDocument(
    author,
    accountId ? `account:${accountId}` : collab.self ? peerAuthorId(collab.self) : '',
  );
  const live = collabLiveStatus({
    mode: board.mode,
    synced: board.ready && board.local !== true && board.mode === 'transport',
    status: board.status,
    transportEnabled: isYjsTransportEnabled(),
    persistenceError: board.persistenceError,
  });
  const [tab, setTab] = useState<Tab>('overview');
  const [contextProblemId, setContextProblemId] = useState<string | undefined>();
  const [highlightCardId, setHighlightCardId] = useState<string | undefined>();

  // The panels skip renders their slice of the board did not cause (see
  // `studyBoardViewEqual`), so what they are handed keeps its identity: the
  // callbacks read the newest board through a ref instead of closing over it.
  const boardRef = useRef(board);
  boardRef.current = board;
  const openProblem = useCallback((problemId: string) => {
    setTab('problems');
    boardRef.current.setFocus(problemId);
  }, []);
  const openProblems = useCallback((problemId?: string) => {
    if (problemId) boardRef.current.setFocus(problemId);
    setTab('problems');
  }, []);
  const discussProblem = useCallback((problemId: string) => {
    setContextProblemId(problemId);
    setTab('discussion');
  }, []);
  const makeCard = useCallback((problemId: string) => {
    const current = boardRef.current;
    const problem = current.problems.find((item) => item.id === problemId);
    const cardId = current.addCard({
      problemId,
      front: problem ? `How would you explain ${problem.title}?` : '',
      tags: problem?.title ?? '',
    });
    setHighlightCardId(cardId);
    setTab('memory');
  }, []);
  const clearContext = useCallback(() => setContextProblemId(undefined), []);

  const exportNotes = () => {
    if (!board.ready) return;
    const title = collab.session.boardTitle || 'Study board';
    const content = buildStudyBoardMarkdown(title, board);
    const slug =
      title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'study-board';
    downloadBlob(new Blob([content], { type: 'text/markdown;charset=utf-8' }), `${slug}.md`);
  };

  return (
    <aside
      id="study-workspace-panel"
      className="study-workspace"
      data-open={open}
      aria-label="Shared study workspace"
    >
      {onToggle ? (
        <button
          type="button"
          className="study-workspace__collapsed"
          onClick={onToggle}
          aria-label="Expand Shared Desk"
          title="Expand Shared Desk"
        >
          <PanelRightOpen size={19} aria-hidden />
          <span>Shared Desk</span>
        </button>
      ) : null}
      <div className="study-workspace__heading">
        <div>
          <span className="study-workspace__eyebrow">Shared desk</span>
          <h2>Study tools</h2>
        </div>
        <div className="study-workspace__heading-actions">
          <button
            type="button"
            className="study-workspace__export"
            aria-label="Export notes"
            onClick={exportNotes}
            disabled={!board.ready}
          >
            <Download size={15} /> <span>Export notes</span>
          </button>
          {onPinToggle ? (
            <button
              type="button"
              className="study-workspace__icon-button"
              aria-label={pinned ? 'Unpin Shared Desk' : 'Pin Shared Desk'}
              aria-pressed={pinned}
              title={pinned ? 'Unpin Shared Desk' : 'Pin Shared Desk'}
              onClick={onPinToggle}
            >
              <Pin size={15} aria-hidden fill={pinned ? 'currentColor' : 'none'} />
            </button>
          ) : null}
          {onToggle ? (
            <button
              type="button"
              className="study-workspace__icon-button"
              aria-label="Collapse Shared Desk"
              title="Collapse Shared Desk"
              onClick={onToggle}
            >
              <PanelRightClose size={16} aria-hidden />
            </button>
          ) : null}
        </div>
      </div>
      <AdmissionRoster />
      <div className="study-workspace__people">
        <BoardParticipantList collab={collab} />
      </div>
      <div className="study-workspace__tabs" role="tablist" aria-label="Study board content">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`study-tab-${id}`}
            aria-selected={tab === id}
            aria-controls={`study-panel-${id}`}
            tabIndex={tab === id ? 0 : -1}
            onClick={() => setTab(id)}
            onKeyDown={(e) => {
              if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
              e.preventDefault();
              const i = TABS.findIndex((t) => t.id === tab);
              const next =
                TABS[(i + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length]!;
              setTab(next.id);
              document.getElementById(`study-tab-${next.id}`)?.focus();
            }}
          >
            <Icon size={15} />
            <span>{label}</span>
            <small>
              {id === 'overview'
                ? board.agenda.length
                : id === 'problems'
                  ? board.problems.length
                  : id === 'memory'
                    ? board.cards.length
                    : board.posts.length}
            </small>
          </button>
        ))}
      </div>
      {!board.ready ? (
        <div className="study-workspace__connection" role="status">
          <span className="study-workspace__connection-icon">
            <RotateCcw size={18} />
          </span>
          <strong>{live.title}</strong>
          <p>{live.body}</p>
          {live.retry ? (
            <button type="button" onClick={board.retry}>
              Retry connection
            </button>
          ) : null}
        </div>
      ) : (
        <>
          <StudySessionPulse board={board} onOpenProblem={openProblem} />
          <div className="study-workspace__content">
            {board.persistenceError ? (
              <p className="study-workspace__error" role="alert">
                Changes are live but saving failed. {board.persistenceError}
              </p>
            ) : null}
            {board.canEdit ? null : (
              <p className="study-workspace__access" role="status">
                {board.canDiscuss
                  ? 'You can post and react in Discuss. The plan, shelf and deck are the host’s to change.'
                  : 'You are watching this desk: the board is locked or your seat is view-only.'}
              </p>
            )}
            {/* Every section stays mounted: a half-written reply or a problem
              search is local state, and switching tabs used to discard it. */}
            <div
              id="study-panel-overview"
              role="tabpanel"
              aria-labelledby="study-tab-overview"
              hidden={tab !== 'overview'}
            >
              <StudyBoardOverview board={board} onOpenProblems={openProblems} />
            </div>
            <div
              id="study-panel-problems"
              role="tabpanel"
              aria-labelledby="study-tab-problems"
              hidden={tab !== 'problems'}
            >
              <StudyProblemShelf board={board} onDiscuss={discussProblem} onMakeCard={makeCard} />
            </div>
            <div
              id="study-panel-memory"
              role="tabpanel"
              aria-labelledby="study-tab-memory"
              hidden={tab !== 'memory'}
            >
              <StudyMemoryDeck
                board={board}
                self={board.reactor}
                highlightCardId={highlightCardId}
              />
            </div>
            <div
              id="study-panel-discussion"
              role="tabpanel"
              aria-labelledby="study-tab-discussion"
              hidden={tab !== 'discussion'}
            >
              <StudyDiscussion
                board={board}
                self={board.reactor}
                contextProblemId={contextProblemId}
                onClearContext={clearContext}
                onSelectProblem={setContextProblemId}
              />
            </div>
          </div>
        </>
      )}
      <div className="study-workspace__footer">
        <Check size={13} /> {live.footer}
      </div>
    </aside>
  );
}
