import { useNeedleGame } from '../HashNeedleGameProvider';

export function NeedleBoard() {
  const { level, state } = useNeedleGame();
  const { windowIndex, patternHash, windowHash, done } = state;
  const m = level.pattern.length;
  const hashesMatch = windowHash === patternHash;

  return (
    <div className="needle-board" role="region" aria-label="Hash Needle board">
      <div className="needle-board__hud">
        <div className="needle-board__pill needle-board__pill--pattern">
          <span>Needle &quot;{level.pattern}&quot;:</span>
          <strong>Hash #{patternHash}</strong>
        </div>
        <div
          className={`needle-board__pill ${
            hashesMatch ? 'needle-board__pill--match' : 'needle-board__pill--window'
          }`}
        >
          <span>
            Window [{windowIndex}..{windowIndex + m - 1}]:
          </span>
          <strong>
            Hash #{windowHash} {hashesMatch ? '(MATCH!)' : ''}
          </strong>
        </div>
      </div>

      <div className="needle-board__tape">
        {level.text.split('').map((char, i) => {
          const inWindow = i >= windowIndex && i < windowIndex + m;
          const isMatched = done && inWindow;

          let charClasses = 'needle-board__char';
          if (inWindow) charClasses += ' needle-board__char--in-window';
          if (isMatched) charClasses += ' needle-board__char--matched';

          return (
            <div key={i} className={charClasses}>
              {i === windowIndex && <span className="needle-board__bracket">WIN</span>}
              <span className="needle-board__letter">{char}</span>
              <span className="needle-board__index">[{i}]</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
