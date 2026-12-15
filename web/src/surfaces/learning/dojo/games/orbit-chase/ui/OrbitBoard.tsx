import { useOrbitGame } from '../OrbitChaseGameProvider';

export function OrbitBoard() {
  const { level, state } = useOrbitGame();
  const { phase, slow, fast, rendezvousNode, cycleEntrance } = state;

  return (
    <div className="orbit-board" role="region" aria-label="Orbit Chase board">
      <div className="orbit-board__hud">
        <div className="orbit-board__pill orbit-board__pill--phase">
          <span>Phase:</span>
          <strong>
            {phase === 'rendezvous'
              ? '1: Collision Chase'
              : phase === 'locate'
                ? '2: Entrance Hunt'
                : 'Cycle Solved'}
          </strong>
        </div>
        <div className="orbit-board__pill orbit-board__pill--slow">
          <span>🐢 Slow:</span>
          <strong>Node {slow}</strong>
        </div>
        <div className="orbit-board__pill orbit-board__pill--fast">
          <span>🐇 Fast:</span>
          <strong>Node {fast}</strong>
        </div>
      </div>

      <div className="orbit-board__arena">
        {level.nodes.map((node) => {
          const isSlowHere = slow === node.id;
          const isFastHere = fast === node.id;
          const isRendezvous = rendezvousNode === node.id;
          const isEntrance = cycleEntrance === node.id;
          const isCycleNode = node.id >= level.cycleStart;

          let nodeClasses = 'orbit-board__node';
          if (isCycleNode) nodeClasses += ' orbit-board__node--cycle';
          if (isEntrance) nodeClasses += ' orbit-board__node--entrance';
          if (isRendezvous) nodeClasses += ' orbit-board__node--rendezvous';

          return (
            <div key={node.id} className={nodeClasses}>
              <span className="orbit-board__node-label">{node.label}</span>
              <div className="orbit-board__avatars">
                {isSlowHere && (
                  <span
                    className="orbit-board__avatar orbit-board__avatar--slow"
                    title="Tortoise (Speed 1)"
                  >
                    S
                  </span>
                )}
                {isFastHere && (
                  <span
                    className="orbit-board__avatar orbit-board__avatar--fast"
                    title="Hare (Speed 2 in Phase 1)"
                  >
                    F
                  </span>
                )}
              </div>
              <span className="orbit-board__node-target">→ {node.next}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
