import { ToolkitRoomScope } from '../toolkit/toolkitRoom';
import { PlanningPokerTool } from './ui/PlanningPokerTool';
import './planning-poker.css';

/**
 * Planning Poker inside the interview Tools view. It shares the Session
 * Toolkit's realtime room when one is mounted above it and brings its own
 * otherwise (standalone use and tests).
 */
export function PlanningPokerWorkspace({
  initialCode = '',
  active = true,
  keyboard = active,
  fitContainer = false,
  sessionControl = true,
}: {
  initialCode?: string;
  active?: boolean;
  /** Vote and host keys listen on the window; a board card turns them on only while focused. */
  keyboard?: boolean;
  /** Lay out by the table's own width (a board card). */
  fitContainer?: boolean;
  /** Hide the header's start/join popover when the surrounding surface hosts one. */
  sessionControl?: boolean;
}) {
  return (
    <ToolkitRoomScope>
      <div
        className="interview-poker-workspace"
        role="region"
        aria-label="Planning Poker"
        style={active ? undefined : { display: 'none' }}
      >
        <PlanningPokerTool
          initialCode={initialCode}
          active={active}
          keyboard={keyboard}
          fitContainer={fitContainer}
          sessionControl={sessionControl}
        />
      </div>
    </ToolkitRoomScope>
  );
}
