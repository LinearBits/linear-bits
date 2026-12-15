/**
 * Renders the active tool for a tools room. The surface is decided by the
 * host-authoritative `RoomState.tool`; a room naming a tool this arcade no
 * longer hosts (an old Planning Poker room) shows nothing.
 */
import { SharedTimerTool } from './shared-timer';

export function ToolStage({ tool }: { tool: string }) {
  return tool === 'shared-timer' ? <SharedTimerTool /> : null;
}
