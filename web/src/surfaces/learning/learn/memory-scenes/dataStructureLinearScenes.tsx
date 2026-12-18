import type { DataStructureMemorySceneModel } from './dataStructureMemoryVisualRegistry';
import { Arrow, BoxNode, Label } from './dataStructureSceneMarks';
import { sceneToken } from './dataStructureSceneShared';

export function StringsScene({
  markerId,
  model,
}: {
  markerId: string;
  model: DataStructureMemorySceneModel | undefined;
}) {
  const variant = model?.variant;
  const seed = sceneToken(model, 0, 'RACECAR').toLowerCase();
  const [first = 'r', second = 'a', third = 'c', center = 'e'] = Array.from(
    seed.padEnd(4, 'x').slice(0, 4),
  );
  const characters =
    variant === 'mirror-hall'
      ? [first, second, third, center, third, second, first]
      : Array.from(seed.padEnd(7, 'x').slice(0, 7));

  return (
    <g
      data-scene-structure="character-rail"
      data-scene-variant={variant}
      data-string-rail={characters.join('')}
    >
      <Label x={160} y={38} accent>
        {model?.familyLabel.toUpperCase() ?? 'TWO CURSORS, ONE SEQUENCE'}
      </Label>
      {characters.map((character, index) => (
        <BoxNode
          key={`${character}-${index}`}
          x={31 + index * 37}
          y={76}
          width={31}
          height={34}
          label={character}
          active={index === 0 || index === characters.length - 1}
        />
      ))}
      <Arrow d="M48 63 Q76 42 103 62" markerId={markerId} accent />
      <Arrow d="M272 63 Q244 42 217 62" markerId={markerId} accent />
      <Label x={48} y={126} accent small>
        LEFT
      </Label>
      <Label x={272} y={126} accent small>
        RIGHT
      </Label>
      <path d="M47 143 H273" className="ds-memory-scene__line ds-memory-scene__line--muted" />
      <Label x={160} y={161} small>
        {variant === 'counter-vault'
          ? 'count · compare · spend'
          : variant === 'window-train'
            ? 'expand · repair · record'
            : variant === 'parser-desk'
              ? 'token · state · accept'
              : variant === 'prefix-archive'
                ? 'prefix · reuse · continue'
                : variant === 'transform-workshop'
                  ? 'read · transform · seal'
                  : 'compare · move · stop'}
      </Label>
      {variant === 'counter-vault' ? (
        <>
          <Label x={67} y={139} accent small>
            ×2
          </Label>
          <Label x={104} y={139} accent small>
            ×1
          </Label>
        </>
      ) : null}
      {variant === 'window-train' ? (
        <path
          d="M103 119 V130 H216 V119"
          className="ds-memory-scene__line ds-memory-scene__line--accent"
        />
      ) : null}
      {variant === 'parser-desk' ? (
        <Arrow d="M101 133 C116 145 126 145 142 133" markerId={markerId} accent />
      ) : null}
      {variant === 'prefix-archive' ? (
        <path d="M31 118 H142" className="ds-memory-scene__line ds-memory-scene__line--accent" />
      ) : null}
      {variant === 'transform-workshop' ? (
        <Arrow d="M181 132 H239" markerId={markerId} accent />
      ) : null}
    </g>
  );
}

export function HashMapsScene({
  markerId,
  model,
}: {
  markerId: string;
  model: DataStructureMemorySceneModel | undefined;
}) {
  const buckets = ['0', '1', '2', '3'];
  const variant = model?.variant;
  const keyToken = sceneToken(model, 0, 'CAT').slice(0, 6);
  const valueToken = sceneToken(model, 1, '7').slice(0, 6);

  return (
    <g data-scene-structure="key-buckets" data-scene-variant={variant}>
      {model ? (
        <Label x={160} y={25} accent>
          {model.familyLabel.toUpperCase()}
        </Label>
      ) : null}
      <BoxNode x={24} y={71} width={66} height={38} label={keyToken} active />
      <Label x={57} y={61} small>
        {variant === 'identity-lab' ? 'CANONICAL KEY' : 'KEY'}
      </Label>
      <circle
        cx="132"
        cy="90"
        r="27"
        className="ds-memory-scene__node ds-memory-scene__node--active"
      />
      <Label x={132} y={87} accent small>
        {variant === 'complement-gate' ? 'NEED' : 'HASH'}
      </Label>
      <Label x={132} y={101} accent>
        {variant === 'complement-gate' ? 'T−X' : '2'}
      </Label>
      <Arrow d="M91 90 H103" markerId={markerId} accent />
      <Arrow d="M159 90 C177 90 177 126 195 126" markerId={markerId} accent />
      <g>
        {buckets.map((bucket, index) => {
          const active = index === 2;
          const y = 46 + index * 40;
          return (
            <g key={bucket}>
              <rect
                x="198"
                y={y}
                width="92"
                height="30"
                rx="7"
                className={
                  active
                    ? 'ds-memory-scene__node ds-memory-scene__node--active'
                    : 'ds-memory-scene__node'
                }
              />
              <Label x={211} y={y + 19} anchor="start" accent={active} small>
                {bucket}
              </Label>
              <Label x={277} y={y + 19} anchor="end" accent={active} small>
                {active
                  ? variant === 'ranking-dock'
                    ? `#1 ${valueToken}`
                    : `${keyToken} → ${valueToken}`
                  : '—'}
              </Label>
            </g>
          );
        })}
      </g>
      {variant === 'frequency-ledger' ? (
        <Label x={132} y={153} accent small>
          +1
        </Label>
      ) : null}
      {variant === 'identity-lab' ? (
        <path
          d="M31 118 C46 136 68 136 84 118"
          className="ds-memory-scene__line ds-memory-scene__line--accent"
        />
      ) : null}
    </g>
  );
}

export function LinkedListsScene({
  markerId,
  model,
}: {
  markerId: string;
  model: DataStructureMemorySceneModel | undefined;
}) {
  const nodes = [
    { x: 37, value: sceneToken(model, 0, '12').slice(0, 4) },
    { x: 112, value: sceneToken(model, 1, '31').slice(0, 4) },
    { x: 187, value: sceneToken(model, 2, '48').slice(0, 4) },
  ];
  const variant = model?.variant;

  return (
    <g data-scene-structure="pointer-chain" data-scene-variant={variant}>
      {model ? (
        <Label x={160} y={28} accent>
          {model.familyLabel.toUpperCase()}
        </Label>
      ) : null}
      <Label x={37} y={49} anchor="start" accent small>
        HEAD
      </Label>
      <Arrow d="M38 55 V72" markerId={markerId} accent />
      {nodes.map((node, index) => (
        <g key={`${node.value}-${index}`}>
          <BoxNode
            x={node.x}
            y={78}
            width={54}
            height={42}
            label={node.value}
            active={index === 0}
          />
          <circle cx={node.x + 43} cy="99" r="4" className="ds-memory-scene__node--active" />
          {index < nodes.length - 1 ? (
            <Arrow d={`M${node.x + 54} 99 H${node.x + 71}`} markerId={markerId} />
          ) : null}
        </g>
      ))}
      <Arrow d="M241 99 H266" markerId={markerId} />
      <rect x="273" y="82" width="16" height="34" rx="4" className="ds-memory-scene__node" />
      <path d="M276 111 L286 87" className="ds-memory-scene__line ds-memory-scene__line--accent" />
      <Label x={281} y={135} small>
        NULL
      </Label>
      <Label x={160} y={172} accent>
        {variant === 'cycle-track'
          ? 'FAST LAPS SLOW'
          : variant === 'merge-lane'
            ? 'PICK THE SMALLER HEAD'
            : variant === 'intersection-yard'
              ? 'WALK THE SHARED TAIL'
              : variant === 'copy-shape-maze'
                ? 'IDENTITY BEFORE EDGES'
                : 'SAVE · REWIRE · ADVANCE'}
      </Label>
      {variant === 'pointer-workbench' ? (
        <Arrow d="M238 66 C190 42 92 42 45 68" markerId={markerId} accent />
      ) : null}
      {variant === 'cycle-track' ? (
        <Arrow d="M240 118 C238 151 127 157 118 122" markerId={markerId} accent />
      ) : null}
      {variant === 'merge-lane' ? (
        <>
          <BoxNode x={75} y={132} width={47} height={28} label={sceneToken(model, 2, '17')} />
          <Arrow d="M123 146 C151 145 160 126 183 111" markerId={markerId} accent />
        </>
      ) : null}
      {variant === 'intersection-yard' ? (
        <Arrow d="M118 154 C151 151 158 119 185 106" markerId={markerId} accent />
      ) : null}
      {variant === 'copy-shape-maze' ? (
        <>
          <path
            d="M64 121 C85 151 174 153 211 121"
            className="ds-memory-scene__line ds-memory-scene__line--accent ds-memory-scene__line--muted"
          />
          <Label x={139} y={149} accent small>
            RANDOM / COPY
          </Label>
        </>
      ) : null}
    </g>
  );
}

export function StacksQueuesScene({
  markerId,
  model,
}: {
  markerId: string;
  model: DataStructureMemorySceneModel | undefined;
}) {
  const variant = model?.variant;
  const stackValues =
    variant === 'expression-foundry'
      ? ['3', '+', '5']
      : model
        ? model.tokens.map((token) => token.slice(0, 4))
        : ['9', '5', '2'];
  const queueValues = model
    ? [model.tokens[1], model.tokens[2], model.tokens[0]].map((token) => token.slice(0, 4))
    : ['4', '7', '8'];

  return (
    <g data-scene-structure="stack-and-queue" data-scene-variant={variant}>
      <path d="M159 38 V165" className="ds-memory-scene__line ds-memory-scene__line--muted" />
      {model ? (
        <Label x={160} y={22} accent>
          {model.familyLabel.toUpperCase()}
        </Label>
      ) : null}
      <Label x={78} y={43} accent>
        {variant === 'expression-foundry'
          ? 'VALUES · OPS'
          : variant === 'augmented-toolbox'
            ? 'VALUE · MIN'
            : 'STACK · LIFO'}
      </Label>
      {stackValues.map((value, index) => (
        <BoxNode
          key={`${value}-${index}`}
          x={51}
          y={64 + index * 34}
          width={58}
          height={28}
          label={value}
          active={index === 0}
        />
      ))}
      <path d="M42 61 V165 H118 V61" className="ds-memory-scene__line" />
      <Arrow d="M123 78 H112" markerId={markerId} accent />
      <Label x={137} y={75} anchor="end" accent small>
        TOP
      </Label>

      <Label x={240} y={43} accent>
        {variant === 'monotonic-roof'
          ? 'MONOTONIC'
          : variant === 'rolling-service-line'
            ? 'ACTIVE WINDOW'
            : 'QUEUE · FIFO'}
      </Label>
      {queueValues.map((value, index) => (
        <BoxNode
          key={`${value}-${index}`}
          x={179 + index * 38}
          y={88}
          width={32}
          height={32}
          label={value}
          active={index === 0}
        />
      ))}
      <Arrow d="M173 104 H180" markerId={markerId} accent />
      <Arrow d="M288 104 H301" markerId={markerId} />
      <Label x={180} y={137} accent small>
        FRONT
      </Label>
      <Label x={287} y={137} small>
        REAR
      </Label>
      {variant === 'monotonic-roof' ? (
        <>
          <path
            d="M181 151 V132 M218 151 V119 M255 151 V106"
            className="ds-memory-scene__line ds-memory-scene__line--accent"
          />
          <Label x={220} y={169} accent small>
            DEFEATED TOPS POP
          </Label>
        </>
      ) : null}
      {variant === 'augmented-toolbox' ? (
        <>
          <Label x={36} y={82} anchor="end" accent small>
            min
          </Label>
          <Label x={36} y={116} anchor="end" accent small>
            min
          </Label>
          <Label x={36} y={150} anchor="end" accent small>
            min
          </Label>
        </>
      ) : null}
    </g>
  );
}
