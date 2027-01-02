import { NetworkIcon, StickyNoteIcon, WrenchIcon } from 'lucide-react';
import { ToolsOverviewPeek } from './boardPeeks';
import { useHoverPeek } from './useHoverPeek';
import './board-view-switch.css';

/** The room's three views: the shared board, System Design Studio, and Session Toolkit. */
export type BoardView = 'ideas' | 'design' | 'tools';

/** `?view=` → view. Old links (`canvas`, `board`) open the board. */
export function parseBoardView(value: string | null | undefined): BoardView {
  if (value === 'tools') return 'tools';
  if (value === 'design' || value === 'system-design') return 'design';
  return 'ideas';
}

export function BoardViewSwitch({
  value,
  onChange,
}: {
  value: BoardView;
  onChange: (view: BoardView) => void;
}) {
  // From the board, a glance at what every tool is doing before switching.
  const toolsPeek = useHoverPeek({
    title: 'Now · session tools',
    disabled: value === 'tools',
    render: () => <ToolsOverviewPeek />,
  });
  return (
    <div className="board-view-switch" role="group" aria-label="Board view">
      <select
        id="interview-workspace-view"
        name="workspace-view"
        className="board-view-switch__compact"
        aria-label="Workspace view"
        value={value}
        onChange={(event) => onChange(parseBoardView(event.target.value))}
      >
        <option value="ideas">Board</option>
        <option value="design">System Design</option>
        <option value="tools">Tools</option>
      </select>
      <button
        tabIndex={0}
        type="button"
        aria-pressed={value === 'ideas'}
        aria-label="Board"
        title="Board"
        onClick={() => onChange('ideas')}
      >
        <StickyNoteIcon size={15} />
        <span className="board-view-switch__label">Board</span>
      </button>
      <button
        tabIndex={0}
        type="button"
        aria-pressed={value === 'design'}
        aria-label="System Design"
        title="System Design Studio"
        onClick={() => onChange('design')}
      >
        <NetworkIcon size={15} />
        <span className="board-view-switch__label">System Design</span>
      </button>
      <button
        type="button"
        tabIndex={0}
        {...toolsPeek.anchorProps}
        aria-pressed={value === 'tools'}
        aria-label="Tools"
        onClick={() => onChange('tools')}
      >
        <WrenchIcon size={15} />
        <span className="board-view-switch__label">Tools</span>
      </button>
      {toolsPeek.node}
    </div>
  );
}
