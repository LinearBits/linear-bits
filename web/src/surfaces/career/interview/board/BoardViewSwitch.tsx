import { StickyNoteIcon, WrenchIcon } from 'lucide-react';
import { ToolsOverviewPeek } from './boardPeeks';
import { useHoverPeek } from './useHoverPeek';
import './board-view-switch.css';

/** The room's two views: the one shared board, and the Session Toolkit. */
export type BoardView = 'ideas' | 'tools';

/** `?view=` → view. Old links (`canvas`, `board`) open the board. */
export function parseBoardView(value: string | null | undefined): BoardView {
  return value === 'tools' ? 'tools' : 'ideas';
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
