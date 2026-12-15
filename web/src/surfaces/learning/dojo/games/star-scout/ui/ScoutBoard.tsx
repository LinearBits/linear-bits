import { useScoutGame } from '../StarScoutGameProvider';

export function ScoutBoard() {
  const { level, state } = useScoutGame();
  const { open, closed, path } = state;
  const cols = level.grid[0]?.length ?? 4;
  const gridWidthRem = cols * 3.4 + (cols - 1) * 0.4 + 2.5;
  const closedSet = new Set(closed);
  const pathSet = new Set(path.map(([r, c]) => `${r},${c}`));
  const openMap = new Map(open.map((node) => [`${node.r},${node.c}`, node]));

  return (
    <div className="scout-board" role="region" aria-label="Star Scout board">
      <div className="scout-board__hud">
        <div className="scout-board__pill scout-board__pill--f">
          <span>Cost Formula:</span>
          <strong>f(n) = g(start) + h(goal)</strong>
        </div>
        <div className="scout-board__pill scout-board__pill--open">
          <span>Open Candidates:</span>
          <strong>{open.length} in Priority Queue</strong>
        </div>
      </div>

      <div
        className="scout-board__grid"
        style={{
          gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
          width: `min(100%, ${gridWidthRem}rem)`,
        }}
      >
        {level.grid.flatMap((rowStr, r) =>
          rowStr.split('').map((char, c) => {
            const key = `${r},${c}`;
            const isStart = r === level.start[0] && c === level.start[1];
            const isGoal = r === level.goal[0] && c === level.goal[1];
            const isWall = char === '#';
            const isPath = pathSet.has(key);
            const isClosed = closedSet.has(key);
            const openNode = openMap.get(key);

            let cellClasses = 'scout-board__cell';
            if (isWall) cellClasses += ' scout-board__cell--wall';
            else if (isPath) cellClasses += ' scout-board__cell--path';
            else if (isStart) cellClasses += ' scout-board__cell--start';
            else if (isGoal) cellClasses += ' scout-board__cell--goal';
            else if (openNode) cellClasses += ' scout-board__cell--open';
            else if (isClosed) cellClasses += ' scout-board__cell--closed';

            return (
              <div key={key} className={cellClasses}>
                <span className="scout-board__char">
                  {isStart ? 'S' : isGoal ? 'G' : isWall ? '#' : openNode ? '·' : ''}
                </span>
                {openNode && (
                  <div className="scout-board__cost">
                    <span className="scout-board__f-val">f:{openNode.f}</span>
                  </div>
                )}
              </div>
            );
          }),
        )}
      </div>
    </div>
  );
}
