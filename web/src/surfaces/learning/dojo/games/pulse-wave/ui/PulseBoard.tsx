import { usePulseGame } from '../PulseWaveGameProvider';

export function PulseBoard() {
  const { level, state } = usePulseGame();
  const { index, currentSum, currentRange, bestSum, bestRange } = state;

  return (
    <div className="pulse-board" role="region" aria-label="Pulse Wave board">
      <div className="pulse-board__stats">
        <div className="pulse-board__meter pulse-board__meter--current">
          <span>Current Sum:</span>
          <strong>{currentSum}</strong>
        </div>
        <div className="pulse-board__meter pulse-board__meter--best">
          <span>Best Peak:</span>
          <strong>{bestSum}</strong>
        </div>
      </div>

      <div className="pulse-board__track">
        {level.nums.map((num, i) => {
          const isActive = i === index;
          const inCurrent = i >= currentRange[0] && i <= currentRange[1];
          const inBest = i >= bestRange[0] && i <= bestRange[1];

          let nodeClasses = 'pulse-board__node';
          if (isActive) nodeClasses += ' pulse-board__node--active';
          if (inCurrent) nodeClasses += ' pulse-board__node--in-current';
          if (inBest) nodeClasses += ' pulse-board__node--in-best';

          return (
            <div key={i} className={nodeClasses}>
              {isActive && <span className="pulse-board__badge">HERE</span>}
              <span
                className={`pulse-board__val ${
                  num >= 0 ? 'pulse-board__val--pos' : 'pulse-board__val--neg'
                }`}
              >
                {num >= 0 ? `+${num}` : num}
              </span>
              <span className="pulse-board__idx">[{i}]</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
