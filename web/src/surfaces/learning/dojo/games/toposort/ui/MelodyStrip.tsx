import { memo } from 'react';
import { MusicIcon } from 'lucide-react';
import { useTopoBoard } from '../TopoGameProvider';

export const MelodyStrip = memo(function MelodyStrip() {
  const { level, locked } = useTopoBoard();

  return (
    <div className="topo-board__melody-strip" aria-label="Melody sequencer ribbon">
      <MusicIcon className="h-3.5 w-3.5 shrink-0 text-accent animate-pulse" aria-hidden />
      {level.nodes.map((_, slot) => {
        const idx = locked[slot];
        const node = idx != null ? level.nodes[idx] : undefined;
        return node ? (
          <span key={slot} className="topo-board__melody-slot--filled">
            <span className="font-mono font-bold text-xs">{node.key}</span>
            <span className="hidden max-w-[4.5rem] truncate text-xs font-medium min-[480px]:inline">
              {node.label}
            </span>
          </span>
        ) : (
          <span key={slot} className="topo-board__melody-slot">
            {slot + 1}
          </span>
        );
      })}
    </div>
  );
});
