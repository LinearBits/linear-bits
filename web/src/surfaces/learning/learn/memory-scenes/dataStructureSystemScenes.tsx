import type { DataStructureMemorySceneModel } from './dataStructureMemoryVisualRegistry';
import { Arrow, BoxNode, Label } from './dataStructureSceneMarks';
import { sceneToken } from './dataStructureSceneShared';

export function GraphsScene({
  markerId,
  model,
}: {
  markerId: string;
  model: DataStructureMemorySceneModel | undefined;
}) {
  const variant = model?.variant;
  const initials = model?.tokens.map((token) => token.slice(0, 1)) ?? ['A', 'B', 'C'];
  const nodes = [
    { id: 'A', label: initials[0], x: 61, y: 75, active: true },
    { id: 'B', label: initials[1], x: 134, y: 48, active: true },
    { id: 'C', label: initials[2], x: 218, y: 61, active: true },
    { id: 'D', label: `${initials[0]}2`, x: 91, y: 139, active: false },
    { id: 'E', label: `${initials[1]}2`, x: 177, y: 136, active: true },
    { id: 'F', label: `${initials[2]}2`, x: 267, y: 126, active: false },
  ];
  const edges = [
    [61, 75, 134, 48, true],
    [61, 75, 91, 139, false],
    [134, 48, 218, 61, true],
    [134, 48, 177, 136, false],
    [91, 139, 177, 136, false],
    [218, 61, 177, 136, true],
    [218, 61, 267, 126, false],
    [177, 136, 267, 126, false],
  ] as const;

  return (
    <g data-scene-structure="vertex-edge-network" data-scene-variant={variant}>
      {model ? (
        <Label x={160} y={22} accent>
          {model.familyLabel.toUpperCase()}
        </Label>
      ) : null}
      {edges.map(([x1, y1, x2, y2, defaultActive], index) => {
        const active =
          variant === 'shortest-route'
            ? [0, 2, 5].includes(index)
            : variant === 'bridge-network-foundry'
              ? index === 6
              : variant === 'dependency-yard'
                ? [0, 2, 6].includes(index)
                : defaultActive;
        return (
          <path
            key={`${x1}-${y1}-${x2}-${y2}`}
            d={`M${x1} ${y1} L${x2} ${y2}`}
            markerEnd={variant === 'dependency-yard' ? `url(#${markerId})` : undefined}
            className={
              active
                ? 'ds-memory-scene__line ds-memory-scene__line--accent'
                : 'ds-memory-scene__line'
            }
          />
        );
      })}
      {nodes.map((node) => (
        <g key={node.id}>
          <circle
            cx={node.x}
            cy={node.y}
            r="17"
            className={
              node.active
                ? 'ds-memory-scene__node ds-memory-scene__node--active'
                : 'ds-memory-scene__node'
            }
          />
          <text x={node.x} y={node.y + 4.5} textAnchor="middle" className="ds-memory-scene__value">
            {node.label}
          </text>
        </g>
      ))}
      {variant !== 'dependency-yard' ? (
        <Arrow d="M227 79 C233 92 220 111 195 127" markerId={markerId} accent />
      ) : null}
      <Label x={160} y={181} accent small>
        {variant === 'shortest-route'
          ? 'RELAX · SETTLE · SKIP STALE'
          : variant === 'dependency-yard'
            ? 'INDEGREE 0 → QUEUE'
            : variant === 'component-forge'
              ? 'FIND ROOT · UNION'
              : variant === 'cycle-color-lab'
                ? 'COLOR · CHECK NEIGHBOR'
                : variant === 'bridge-network-foundry'
                  ? 'DISCOVERY · LOW-LINK'
                  : variant === 'state-expedition'
                    ? 'NODE + RESOURCE = STATE'
                    : 'VISIT · MARK · EXPLORE'}
      </Label>
      {variant === 'shortest-route' ? (
        <>
          <Label x={98} y={54} accent small>
            2
          </Label>
          <Label x={177} y={49} accent small>
            4
          </Label>
          <Label x={201} y={103} accent small>
            1
          </Label>
        </>
      ) : null}
      {variant === 'component-forge' ? (
        <>
          <ellipse
            cx="98"
            cy="97"
            rx="62"
            ry="69"
            className="ds-memory-scene__line ds-memory-scene__line--accent"
          />
          <ellipse
            cx="226"
            cy="99"
            rx="67"
            ry="66"
            className="ds-memory-scene__line ds-memory-scene__line--muted"
          />
        </>
      ) : null}
      {variant === 'cycle-color-lab' ? (
        <path
          d="M61 75 L134 48 L218 61 L177 136 L91 139 Z"
          className="ds-memory-scene__line ds-memory-scene__line--accent"
        />
      ) : null}
      {variant === 'bridge-network-foundry' ? (
        <Label x={244} y={88} accent small>
          LOW &gt; DISC
        </Label>
      ) : null}
      {variant === 'state-expedition' ? (
        <Label x={267} y={158} accent small>
          r,c,k
        </Label>
      ) : null}
    </g>
  );
}

export function DesignScene({
  markerId,
  model,
}: {
  markerId: string;
  model: DataStructureMemorySceneModel | undefined;
}) {
  const variant = model?.variant;
  const first = sceneToken(model, 0, 'API');
  const second = sceneToken(model, 1, 'STATE');
  const third = sceneToken(model, 2, 'RULE');

  return (
    <g data-scene-structure="stateful-interface-blueprint" data-scene-variant={variant}>
      {model ? (
        <Label x={160} y={22} accent>
          {model.familyLabel.toUpperCase()}
        </Label>
      ) : null}

      {variant === 'hierarchy-version' ? (
        <>
          <BoxNode x={119} y={39} width={82} height={30} label={first} active />
          <Arrow d="M141 69 L86 103" markerId={markerId} accent />
          <Arrow d="M179 69 L234 103" markerId={markerId} accent />
          <BoxNode x={42} y={105} width={88} height={31} label={second} />
          <BoxNode x={190} y={105} width={88} height={31} label={third} />
          <path
            d="M66 143 H254 M78 151 H266 M90 159 H278"
            className="ds-memory-scene__line ds-memory-scene__line--muted"
          />
          <Label x={160} y={180} accent small>
            IDENTITY · VERSION · LOOKUP
          </Label>
        </>
      ) : variant === 'composite-index' ? (
        <>
          <rect x="26" y="43" width="86" height="112" rx="12" className="ds-memory-scene__node" />
          {[0, 1, 2].map((index) => (
            <g key={index}>
              <path
                d={`M34 ${72 + index * 28} H104`}
                className="ds-memory-scene__line ds-memory-scene__line--muted"
              />
              <Label x={69} y={64 + index * 28} small>
                {[first, second, third][index] ?? third}
              </Label>
            </g>
          ))}
          <BoxNode x={132} y={78} width={74} height={48} label="INDEX" active />
          <BoxNode x={236} y={78} width={58} height={48} label="O(1)" />
          <Arrow d="M112 101 H130" markerId={markerId} accent />
          <Arrow d="M206 101 H234" markerId={markerId} accent />
          <path
            d="M168 128 C168 157 68 161 68 156"
            className="ds-memory-scene__line ds-memory-scene__line--accent"
          />
          <Label x={160} y={180} accent small>
            PRIMARY STORE ↔ SECONDARY INDEX
          </Label>
        </>
      ) : variant === 'temporal-scheduler' ? (
        <>
          <path d="M35 118 H288" className="ds-memory-scene__line" />
          {[47, 91, 135, 179, 223, 267].map((x, index) => (
            <g key={x}>
              <path d={`M${x} 109 V127`} className="ds-memory-scene__line" />
              <Label x={x} y={143} small>
                {index}
              </Label>
            </g>
          ))}
          <rect x="46" y="61" width="104" height="25" rx="9" className="ds-memory-scene__node" />
          <rect
            x="112"
            y="87"
            width="112"
            height="25"
            rx="9"
            className="ds-memory-scene__node ds-memory-scene__node--active"
          />
          <rect x="202" y="43" width="66" height="25" rx="9" className="ds-memory-scene__node" />
          <Label x={98} y={78} small>
            {first}
          </Label>
          <Label x={168} y={104} accent small>
            {second}
          </Label>
          <Label x={235} y={60} small>
            {third}
          </Label>
          <Arrow d="M61 153 H253" markerId={markerId} accent />
          <Label x={160} y={180} accent small>
            RELEASE · ASSIGN · ADVANCE CLOCK
          </Label>
        </>
      ) : variant === 'stream-buffer' ? (
        <>
          {[46, 78, 110].map((x, index) => (
            <g key={x}>
              <circle cx={x} cy="96" r="15" className="ds-memory-scene__node" />
              <Label x={x} y={100} small>
                {[first, second, third][index] ?? third}
              </Label>
            </g>
          ))}
          <Arrow d="M126 96 H146" markerId={markerId} accent />
          <rect
            x="150"
            y="61"
            width="84"
            height="70"
            rx="13"
            className="ds-memory-scene__node ds-memory-scene__node--active"
          />
          <Label x={192} y={83} accent small>
            BUFFER
          </Label>
          <path d="M164 96 H220 M164 111 H204" className="ds-memory-scene__line" />
          <Arrow d="M234 96 H270" markerId={markerId} accent />
          <path d="M279 70 V123" className="ds-memory-scene__line ds-memory-scene__line--muted" />
          <Label x={160} y={180} accent small>
            CONSUME · CARRY · RESUME
          </Label>
        </>
      ) : variant === 'randomized-selector' ? (
        <>
          <path d="M42 116 H280" className="ds-memory-scene__line" />
          {[
            [42, 88, first],
            [88, 174, second],
            [174, 280, third],
          ].map(([x1, x2, label], index) => (
            <g key={String(label)}>
              <rect
                x={Number(x1)}
                y="83"
                width={Number(x2) - Number(x1)}
                height="42"
                className={
                  index === 1
                    ? 'ds-memory-scene__node ds-memory-scene__node--active'
                    : 'ds-memory-scene__node'
                }
              />
              <Label x={(Number(x1) + Number(x2)) / 2} y={108} accent={index === 1} small>
                {String(label)}
              </Label>
            </g>
          ))}
          <path
            d="M160 42 L174 73 L146 73 Z"
            className="ds-memory-scene__node ds-memory-scene__node--active"
          />
          <Arrow d="M160 70 V81" markerId={markerId} accent />
          <Label x={160} y={180} accent small>
            DRAW · MAP · RETURN ONE
          </Label>
        </>
      ) : variant === 'service-router' ? (
        <>
          {[47, 47, 47].map((x, index) => (
            <circle
              key={index}
              cx={x}
              cy={62 + index * 43}
              r="12"
              className="ds-memory-scene__node"
            />
          ))}
          <Arrow d="M62 105 H124" markerId={markerId} accent />
          <BoxNode x={125} y={72} width={76} height={66} label="ROUTE" active />
          <Arrow d="M201 91 H254" markerId={markerId} accent />
          <Arrow d="M201 119 H254" markerId={markerId} accent />
          <BoxNode x={255} y={70} width={42} height={34} label={first} />
          <BoxNode x={255} y={116} width={42} height={34} label={second} />
          <Label x={163} y={64} accent small>
            {third}
          </Label>
          <Label x={160} y={180} accent small>
            IDENTITY · POLICY · HEALTH
          </Label>
        </>
      ) : (
        <>
          <BoxNode x={28} y={82} width={76} height={42} label={first} />
          <BoxNode x={123} y={65} width={76} height={76} label={second} active />
          <BoxNode x={218} y={82} width={76} height={42} label={third} />
          <Arrow d="M104 103 H121" markerId={markerId} accent />
          <Arrow d="M199 103 H216" markerId={markerId} accent />
          <path
            d="M160 145 C160 169 65 168 65 126"
            className="ds-memory-scene__line ds-memory-scene__line--accent"
          />
          <Label x={160} y={180} accent small>
            OPERATION · MUTATION · INVARIANT
          </Label>
        </>
      )}
    </g>
  );
}
