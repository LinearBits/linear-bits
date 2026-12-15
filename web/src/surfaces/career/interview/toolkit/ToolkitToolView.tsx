/**
 * One Session Toolkit tool, lazily loaded. The Tools view, the board rail's
 * panel and the mode dock all render tools through this, inside the one
 * toolkit store, so a tool shows the same state wherever it is open. Each tool
 * is its own chunk: the board loads only the ones someone opens.
 */
import { lazy, Suspense } from 'react';
import { ToolEmbeddedContext, ToolVisibleContext } from './toolEmbedding';
import { toolkitTool, type ToolkitToolId } from './toolkitCatalog';
import './toolkit.css';
import '../board/interview-tools.css';

const PlanningPokerWorkspace = lazy(() =>
  import('../planning-poker').then((module) => ({ default: module.PlanningPokerWorkspace })),
);
const LivePolls = lazy(() => import('./polls/LivePolls').then((m) => ({ default: m.LivePolls })));
const RetroBoard = lazy(() =>
  import('./retro/RetroBoard').then((m) => ({ default: m.RetroBoard })),
);
const SessionNotes = lazy(() =>
  import('./notes/SessionNotes').then((m) => ({ default: m.SessionNotes })),
);
const TeamPulse = lazy(() => import('./pulse/TeamPulse').then((m) => ({ default: m.TeamPulse })));
const RandomPicker = lazy(() =>
  import('./picker/RandomPicker').then((m) => ({ default: m.RandomPicker })),
);
const InterviewStageTimer = lazy(() =>
  import('../board/InterviewStageTimer').then((m) => ({ default: m.InterviewStageTimer })),
);
const InterviewRubricScorecard = lazy(() =>
  import('../board/InterviewRubricScorecard').then((m) => ({
    default: m.InterviewRubricScorecard,
  })),
);
const InterviewQuestionBank = lazy(() =>
  import('../board/InterviewQuestionBank').then((m) => ({ default: m.InterviewQuestionBank })),
);

function ToolBody({
  tool,
  active,
  inCard,
  initialPokerCode,
}: {
  tool: ToolkitToolId;
  active: boolean;
  inCard: boolean;
  initialPokerCode: string;
}) {
  switch (tool) {
    case 'poker':
      return (
        <PlanningPokerWorkspace
          initialCode={initialPokerCode}
          active={inCard || active}
          keyboard={active}
          fitContainer={inCard}
          sessionControl={false}
        />
      );
    case 'timer':
      return <InterviewStageTimer />;
    case 'rubric':
      return <InterviewRubricScorecard />;
    case 'questions':
      return <InterviewQuestionBank />;
    case 'polls':
      return <LivePolls />;
    case 'retro':
      return <RetroBoard />;
    case 'notes':
      return <SessionNotes />;
    case 'pulse':
      return <TeamPulse />;
    case 'picker':
      return <RandomPicker />;
  }
}

export function ToolkitToolView({
  tool,
  active = true,
  inCard = false,
  embedded = false,
  visible,
  initialPokerCode = '',
}: {
  tool: ToolkitToolId;
  /**
   * Planning Poker listens for its window keys only while active. Outside a
   * panel it also means "on screen": a hidden Tools view stops its clocks.
   */
  active?: boolean;
  /** Inside a panel or card: lay out by its width and stay live while unfocused. */
  inCard?: boolean;
  /** Inside a host that names the tool and says solo or live (the rail's panel). */
  embedded?: boolean;
  /** On screen, when the host knows better (a card zoomed out or off the stage stops its clocks). */
  visible?: boolean;
  initialPokerCode?: string;
}) {
  const title = toolkitTool(tool)?.title ?? 'tool';
  return (
    <ToolEmbeddedContext.Provider value={embedded}>
      <ToolVisibleContext.Provider value={visible ?? (inCard || active)}>
        <Suspense fallback={<p role="status">Opening {title}…</p>}>
          <ToolBody
            tool={tool}
            active={active}
            inCard={inCard}
            initialPokerCode={initialPokerCode}
          />
        </Suspense>
      </ToolVisibleContext.Provider>
    </ToolEmbeddedContext.Provider>
  );
}
