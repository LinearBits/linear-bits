import { useMemo } from 'react';
import { ListOrderedIcon } from 'lucide-react';
import { EmptyState } from '@linearbits/design/components';
import { useCanvasFrame } from '@/lib/canvas/canvasContext';
import { useWorkspaceAppearance } from '@/store/workspace';
import { MoveLog } from '../../../../components/shared/MoveLog';
export function ReplayContent({ columns = 2 }: { columns?: number }) {
  const { frames, player, frame } = useCanvasFrame();
  const { tweaks } = useWorkspaceAppearance();
  const moves = useMemo(() => frames.map((f) => f.move), [frames]);
  if (!tweaks.caption && !tweaks.moveLog) {
    return (
      <EmptyState
        icon={<ListOrderedIcon className="h-5 w-5" />}
        title="Replay hidden"
        hint="Enable captions or moves in Controls."
      />
    );
  }
  return (
    <div className="viz-replay-content flex flex-col gap-2">
      {tweaks.caption && (
        <div
          className={`caption viz-caption ${frame.move.tone ?? 'default'}`}
          style={{ marginTop: 0 }}
        >
          {frame.move.caption}
        </div>
      )}
      {tweaks.moveLog && (
        <MoveLog
          moves={moves}
          index={player.index}
          onSelect={player.goTo}
          columns={columns}
          breakpoints={player.breakpoints}
          onToggleBreakpoint={player.toggleBreakpoint}
        />
      )}
    </div>
  );
}
