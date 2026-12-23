import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { Columns2Icon, FileTextIcon, NetworkIcon } from 'lucide-react';
import { ProblemPanelBody } from '../problem/ProblemPanelBody';
import { VizPanelBody } from '../visualize/VizPanelBody';
import {
  CodeStudioBody,
  CodeStudioFooter,
  CodeStudioToolbar,
} from '@/surfaces/learning/learn/studio/CodeStudio';
import { PuzzlePiece } from '@/surfaces/learning/learn/mind-maps/puzzle/PuzzlePiece';
import {
  PUZZLE_BLEED,
  PUZZLE_JOINT_DEPTH,
  type PuzzleJointSpec,
} from '@/surfaces/learning/learn/mind-maps/puzzle/puzzleGeometry';

import { useCanvasStatic } from '@/surfaces/collaboration/canvas';
import { TransportBar } from '@/surfaces/collaboration/canvas/ui/TransportBarCore';
import { cn } from '@/lib/utils/cn';
import { isConceptCourse } from '@/lib/canvas/conceptCourse';

export type WorkbenchPieceRole = 'problem' | 'stage' | 'code';
export type WorkbenchLayout = 'row' | 'stacked';

const LOCKED = { state: 'locked' as const };

/**
 * Three pieces, two seams. In a row the tabs face right and the next piece
 * sockets them. Stacked, the stage/code seam drops to the shared horizontal
 * edge — the same move the example input/output pair makes when it is narrow.
 */
export function workbenchJoints(
  layout: WorkbenchLayout,
): Record<WorkbenchPieceRole, PuzzleJointSpec[]> {
  if (layout === 'stacked') {
    return {
      problem: [{ side: 'right', at: 0.5, kind: 'tab', ...LOCKED }],
      stage: [
        { side: 'left', at: 0.5, kind: 'socket', ...LOCKED },
        { side: 'bottom', at: 0.5, kind: 'tab', ...LOCKED },
      ],
      code: [{ side: 'top', at: 0.5, kind: 'socket', ...LOCKED }],
    };
  }
  return {
    problem: [{ side: 'right', at: 0.5, kind: 'tab', ...LOCKED }],
    stage: [
      { side: 'left', at: 0.5, kind: 'socket', ...LOCKED },
      { side: 'right', at: 0.5, kind: 'tab', ...LOCKED },
    ],
    code: [{ side: 'left', at: 0.5, kind: 'socket', ...LOCKED }],
  };
}

function useWorkbenchLayout(): WorkbenchLayout {
  const [layout, setLayout] = useState<WorkbenchLayout>('row');
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia('(max-width: 1080px)');
    const apply = () => setLayout(query.matches ? 'stacked' : 'row');
    apply();
    query.addEventListener('change', apply);
    return () => query.removeEventListener('change', apply);
  }, []);
  return layout;
}

function WorkbenchPiece({
  role,
  joints,
  children,
}: {
  role: WorkbenchPieceRole;
  joints: readonly PuzzleJointSpec[];
  children: ReactNode;
}) {
  return (
    <div className={cn('workbench-piece', `workbench-piece--${role}`)}>
      <PuzzlePiece joints={joints}>{children}</PuzzlePiece>
    </div>
  );
}

/** Channel header — same single-line band the interview console uses on a card. */
function WorkbenchCardHeader({
  label,
  icon,
  toolbar,
}: {
  label: string;
  icon: ReactNode;
  toolbar?: ReactNode;
}) {
  return (
    <div className="workbench-card__header nodrag">
      <span className="workbench-card__title">
        <span className="workbench-card__icon" aria-hidden>
          {icon}
        </span>
        {label}
      </span>
      {toolbar ? <div className="workbench-card__tools nodrag">{toolbar}</div> : null}
    </div>
  );
}

/** Visualize workbench — problem, visualizer, and code studio as one locked jigsaw. */
export function WorkbenchPanelBody({
  showBigO,
  onBigOOpenChange,
}: {
  showBigO?: boolean;
  onBigOOpenChange?: (open: boolean) => void;
}) {
  const { item } = useCanvasStatic();
  const conceptCourse = isConceptCourse(item);
  const layout = useWorkbenchLayout();
  const joints = workbenchJoints(layout);

  return (
    <div
      className={cn(
        'workbench',
        conceptCourse ? 'workbench--concept-course' : 'workbench--standard',
      )}
      data-layout={layout}
      style={
        {
          '--wb-bleed': `${PUZZLE_BLEED}px`,
          '--wb-joint-depth': `${PUZZLE_JOINT_DEPTH}px`,
        } as CSSProperties
      }
    >
      <WorkbenchPiece role="problem" joints={joints.problem}>
        <aside className="workbench-card workbench-card--problem">
          <WorkbenchCardHeader label="Problem" icon={<FileTextIcon />} />
          <div className="workbench-card__body workbench-card__body--scroll">
            <ProblemPanelBody briefArt="illustration" />
          </div>
        </aside>
      </WorkbenchPiece>
      <div className="workbench-stage">
        <WorkbenchPiece role="stage" joints={joints.stage}>
          <section className="workbench-card workbench-card--stage" aria-label="Visualizer">
            <WorkbenchCardHeader label="Visualizer" icon={<NetworkIcon />} />
            <div className="workbench-card__body workbench-section-body workbench-section-body--visualizer nowheel">
              <VizPanelBody
                {...(showBigO !== undefined ? { showBigO } : {})}
                {...(onBigOOpenChange !== undefined ? { onBigOOpenChange } : {})}
                showTransport={false}
              />
            </div>
            <div className="workbench-transport-strip nodrag">
              <TransportBar />
            </div>
          </section>
        </WorkbenchPiece>
        <WorkbenchPiece role="code" joints={joints.code}>
          <section className="workbench-card workbench-card--code" aria-label="Code Studio">
            <WorkbenchCardHeader
              label="Code Studio"
              icon={<Columns2Icon />}
              toolbar={<CodeStudioToolbar />}
            />
            <div className="workbench-card__body workbench-section-body workbench-section-body--studio nowheel">
              <CodeStudioBody />
            </div>
            <CodeStudioFooter />
          </section>
        </WorkbenchPiece>
      </div>
    </div>
  );
}
