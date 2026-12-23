import { pegGlyph } from './pegGlyphs';
import type { SceneAction, SceneMoment } from './pegSceneStories';
import type { PegOption } from './pegs';

const Feather = pegGlyph('feather');

export function subjectPose(action: SceneAction, moment: SceneMoment): string {
  if (moment === 'windup') return 'translate(0 0)';
  const hit = moment === 'impact';
  switch (action) {
    case 'squeeze':
      return `translate(150 169) scale(${hit ? '1.12 .72' : '1.06 .86'}) translate(-150 -169)`;
    case 'spin':
      return `rotate(${hit ? 42 : -18} 149 143)`;
    case 'spill':
      return `rotate(${hit ? -80 : -90} 149 154) translate(0 -5)`;
    case 'launch':
      return `translate(8 ${hit ? -34 : -26}) rotate(-12 149 143)`;
    case 'bounce':
      return `translate(0 ${hit ? -30 : -16}) rotate(${hit ? 9 : -6} 149 143)`;
    case 'stretch':
      return 'translate(149 153) scale(1.13 .85) translate(-149 -153)';
    case 'fold':
      return 'translate(149 153) scale(.68 1) rotate(-10) translate(-149 -153)';
    case 'stamp':
      return `translate(0 ${hit ? 14 : 6})`;
    case 'pull':
      return `translate(-7 2) rotate(-8 149 185)`;
    case 'tickle':
      return `rotate(${hit ? -11 : 7} 149 185)`;
    case 'blast':
      return `rotate(${hit ? 10 : -5} 149 185)`;
    case 'beam':
      return 'rotate(4 149 170)';
    default:
      return 'translate(0 0)';
  }
}

export function ContactFlash({ x = 110, y = 142 }: { x?: number; y?: number }) {
  return (
    <g transform={`translate(${x} ${y})`} data-scene-contact="impact">
      <path
        d="m0-19 5 12 12-8-5 13 12 4-13 5 4 12-12-7-7 12-2-14-14 1 10-10-10-8 14 1Z"
        fill="#ffd57a"
        stroke="#fff9dc"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="m-24-16-5-6m52 2 7-3m-5 30 7 3"
        fill="none"
        stroke="#d49757"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </g>
  );
}

export function SceneTool({
  action,
  moment,
  glyph,
  grip,
  mouth,
}: {
  action: SceneAction;
  moment: SceneMoment;
  glyph: string;
  grip: { x: number; y: number };
  mouth: { x: number; y: number };
}) {
  const ready = moment === 'windup';
  const revealed = moment === 'reveal';
  const start = `M${grip.x} ${grip.y}`;
  const turn = (angle: number) => `rotate(${angle} ${grip.x} ${grip.y})`;
  const breath = `M${mouth.x} ${mouth.y}Q76 122 110 135M${mouth.x} ${mouth.y + 3}Q76 146 109 146M${mouth.x} ${mouth.y + 6}Q76 168 99 158`;
  if (
    action === 'blast' &&
    [
      'candle',
      'flame',
      'ear',
      'shell',
      'skull',
      'kettle',
      'mic',
      'saxophone',
      'moon-diner-1',
    ].includes(glyph)
  )
    return (
      <g
        data-scene-tool="breath"
        className="peg-story__fade"
        opacity={ready ? 0.3 : 1}
        fill="none"
        strokeLinecap="round"
      >
        <path d={breath} stroke="#709eb4" strokeWidth="5" opacity=".5" />
        <path d={breath} stroke="#e2faff" strokeWidth="2.5" />
      </g>
    );
  if (action === 'blast' && ['guitar', 'violin', 'ukulele'].includes(glyph))
    return (
      <g
        data-scene-tool={glyph === 'violin' ? 'bow' : 'pick'}
        className="peg-story__move"
        transform={turn(ready ? -18 : 8)}
      >
        <path d={`${start}L116 144`} stroke="#ccac83" strokeWidth="4" strokeLinecap="round" />
        {glyph === 'violin' ? (
          <path d="m97 134 40 32m-42-28 40 32" stroke="#f0dcc0" strokeWidth="2" />
        ) : (
          <path d="m108 131 15 5-5 19-14-16Z" fill="#f6d67d" stroke="#7f6c5a" strokeWidth="1.5" />
        )}
      </g>
    );
  if (action === 'smash')
    return (
      <g
        className="peg-story__move"
        transform={turn(ready ? -48 : revealed ? 52 : 4)}
        data-scene-tool="hammer"
      >
        <path d={`${start}L105 133`} stroke="#684e3b" strokeWidth="7" strokeLinecap="round" />
        <path d={`${start}L104 133`} stroke="#dab884" strokeWidth="3" strokeLinecap="round" />
        <g transform="rotate(40 105 130)">
          <rect
            x="85"
            y="119"
            width="38"
            height="22"
            rx="4"
            fill="#7493a7"
            stroke="#435d72"
            strokeWidth="2"
          />
          <path d="M89 123h30" stroke="#dbf1f2" strokeWidth="4" />
        </g>
      </g>
    );
  if (action === 'tickle')
    return (
      <g className="peg-story__move" transform={turn(ready ? -30 : 6)} data-scene-tool="feather">
        <path d={`${start}L107 126`} stroke="#c29767" strokeWidth="3" strokeLinecap="round" />
        <Feather className="peg-story-prop" x={85} y={103} width={40} height={40} />
      </g>
    );
  if (action === 'beam')
    return (
      <g data-scene-tool="light" className="peg-story__move" transform={turn(ready ? -14 : 0)}>
        <path
          d={`M${grip.x - 5} ${grip.y - 5}l21-15 10 12-22 15Z`}
          fill="#6e86a3"
          stroke="#415b71"
          strokeWidth="2"
        />
        <path
          d={`M${grip.x + 12} ${grip.y - 22}l11-5 11 16-10 7Z`}
          fill="#f8dd94"
          stroke="#657c91"
          strokeWidth="2"
        />
        <path
          d={`M${grip.x + 26} ${grip.y - 25} 147 107 178 177 ${grip.x + 31} ${grip.y - 10}Z`}
          fill="#fff2b4"
          opacity={ready ? '.1' : '.55'}
        />
      </g>
    );
  if (['pull', 'stretch', 'launch', 'spin', 'portal'].includes(action))
    return (
      <g data-scene-tool="tether" fill="none" strokeLinecap="round">
        <path
          d={ready ? `${start}Q84 208 123 167q22-18 36-2` : `${start}L123 163q23-17 44 0`}
          stroke="#706149"
          strokeWidth="4"
        />
        <path
          d={ready ? `${start}Q84 207 123 166q22-18 36-2` : `${start}L123 162q23-17 44 0`}
          stroke="#f2d89d"
          strokeWidth="2"
        />
        <path d="m120 158 5 10m-1-12 5 10" stroke="#dab67d" strokeWidth="3" />
        {!ready && <path d="m81 177 2-8m15 3 4-7" stroke="#fff8dd" strokeWidth="2" />}
      </g>
    );
  if (action === 'blast')
    return (
      <g
        data-scene-tool="striker"
        className="peg-story__move"
        transform={turn(ready ? -38 : revealed ? 16 : 2)}
      >
        <path d={`${start}L114 151`} stroke="#766251" strokeWidth="5" strokeLinecap="round" />
        <ellipse cx="117" cy="148" rx="10" ry="8" fill="#dfb876" stroke="#8b7358" strokeWidth="2" />
      </g>
    );
  if (action === 'pop')
    return (
      <g data-scene-tool="pin" className="peg-story__move" transform={turn(ready ? -24 : 0)}>
        <path d={`${start}L108 142`} stroke="#d5e2e4" strokeWidth="3" />
        <circle cx={grip.x} cy={grip.y} r="5" fill="#ed9d91" stroke="#785e6a" />
      </g>
    );
  return (
    <g data-scene-tool="lever" className="peg-story__move" transform={turn(ready ? -16 : 0)}>
      <path d={`${start}L104 166`} stroke="#65594b" strokeWidth="6" strokeLinecap="round" />
      <path d={`${start}L104 164`} stroke="#ebc28e" strokeWidth="3" strokeLinecap="round" />
      <path d="M104 152v25" stroke="#e7c3a4" strokeWidth="8" strokeLinecap="round" />
    </g>
  );
}

export function PhysicalEffects({
  action,
  moment,
  id,
  glyph,
}: {
  action: SceneAction;
  moment: SceneMoment;
  id: string;
  glyph: string;
}) {
  const active = moment !== 'windup';
  return (
    <g
      className="peg-story__fade"
      opacity={active ? 1 : 0}
      data-scene-effect={action}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {['smash', 'pop'].includes(action) && (
        <>
          <path
            d="m87 129-15-7 5 13Zm119 33 11-8 5 12ZM112 211l-11 9 16 1Z"
            fill="var(--peg-highlight)"
            stroke="var(--peg-ink)"
            strokeWidth="1"
          />
          <path d="m76 106-6-6m140 18 10-5m-9 70 10 3" stroke="#fff3c6" strokeWidth="3" />
        </>
      )}
      {action === 'spill' && (
        <>
          <path
            d="M88 151c-13 26 20 43 57 50s45 16 56 19c-41 15-88 4-81-9 4-6-54-22-39-58Z"
            fill="var(--peg-highlight)"
            stroke="var(--peg-ink)"
            strokeWidth="1"
            opacity=".85"
          />
          <path d="M85 162q-3 24 52 42m-25-5 28 12" stroke="#fff5d4" strokeWidth="3" />
        </>
      )}
      {action === 'squeeze' && (
        <>
          <path
            d="M145 123q-14-60-30-28m32 26q23-66 44-22m-43 20q-2-45 11-41"
            stroke="var(--peg-highlight)"
            strokeWidth="7"
          />
          <path d="M145 123q-14-60-30-28m32 26q23-66 44-22" stroke="#fff9de" strokeWidth="2.5" />
          <ellipse cx="118" cy="99" rx="4" ry="6" fill="var(--peg-highlight)" />
          <ellipse cx="192" cy="103" rx="4" ry="6" fill="var(--peg-highlight)" />
        </>
      )}
      {action === 'spin' && (
        <>
          <ellipse
            cx="153"
            cy="141"
            rx="78"
            ry="49"
            transform="rotate(-24 153 141)"
            stroke="#fff7cf"
            strokeWidth="3"
            strokeDasharray="43 15"
          />
          <path
            d="m91 86 2 15 15-6m99 87 5-15-16-1"
            fill="#ffe5a3"
            stroke="#b99b6b"
            strokeWidth="1"
          />
        </>
      )}
      {action === 'blast' && (
        <>
          <path
            d="M104 123q-25 17-15 40m8-51q-38 23-25 62m15-71q-45 30-34 70"
            stroke="#fff4bf"
            strokeWidth="5"
          />
          <path d="M104 123q-25 17-15 40m8-51q-38 23-25 62" stroke="#caa56c" strokeWidth="1.4" />
          {[
            'record',
            'bell',
            'drum',
            'guitar',
            'headphones',
            'keyboard',
            'piano',
            'radio',
            'shell',
            'xylophone',
            'mic',
            'triangle',
            'violin',
            'jukebox',
            'saxophone',
            'ukulele',
            'moon-diner-3',
          ].includes(glyph) && (
            <path
              d="m183 97 1-16 12-2v14m-16 2a4 3 0 1 0 8 0m4-2a4 3 0 1 0 8 0"
              fill="#dcac65"
              stroke="#6c6267"
              strokeWidth="1.3"
            />
          )}
        </>
      )}
      {action === 'launch' && (
        <>
          <path
            d="m136 179-28 37 31-17 8 17 15-36Z"
            fill="#f5bd75"
            stroke="#fff0bd"
            strokeWidth="2"
          />
          <path d="m100 199-13 23m83-19-3 16m12-46 10-14" stroke="#fff4d2" strokeWidth="3" />
        </>
      )}
      {action === 'bounce' && (
        <>
          <path d="M132 212h27c16-5-35-9-24-15s36-4 20-10" stroke="#728f9f" strokeWidth="5" />
          <path d="M132 211h27c16-5-35-9-24-15s36-4 20-10" stroke="#d2e8e8" strokeWidth="2" />
          <path d="m91 196-5-16m99 15 5-16" stroke="#fff1c9" strokeWidth="3" />
        </>
      )}
      {action === 'stamp' && (
        <>
          <ellipse
            cx="154"
            cy="214"
            rx="48"
            ry="11"
            fill="var(--peg-fill)"
            stroke="var(--peg-ink)"
            strokeWidth="1"
            opacity=".7"
          />
          <path
            d="m105 207-10-6m112 3 12-5m-111 20-14 3m108-6 12 7"
            stroke="var(--peg-fill)"
            strokeWidth="4"
          />
        </>
      )}
      {action === 'stretch' && (
        <path
          d="M91 129q51-27 107 2m-104 59q42 18 101-5"
          stroke="#e9cea0"
          strokeWidth="4"
          strokeDasharray="7 4"
        />
      )}
      {action === 'fold' && (
        <path
          d="m145 92 25 77-49 32 24-109 25 77"
          fill="#fff4c6"
          fillOpacity=".27"
          stroke="#fff6dc"
          strokeWidth="2"
          strokeDasharray="5 4"
        />
      )}
      {action === 'pull' && (
        <path
          d="M184 184q-22 31-75 29m77-23q-24 33-63 30"
          stroke="#7a8a82"
          strokeWidth="2"
          strokeDasharray="5 5"
        />
      )}
      {action === 'tickle' && (
        <>
          <path
            d="M107 92q4-9 8 0m-2 9q5 8 10-1M191 140q4-9 8 0m-2 9q5 8 10-1"
            stroke="#fff1c0"
            strokeWidth="4"
          />
          <path d="m103 103-10-3m113 63 10 2" stroke="#d9af68" strokeWidth="2" />
        </>
      )}
      {action === 'beam' && (
        <>
          <ellipse cx="174" cy="124" rx="37" ry="49" fill={`url(#${id}-reveal)`} />
          <path
            d="M158 84h-10v13m46-13h10v13m-56 55v13h10m46-13v13h-10"
            stroke="#e1ffff"
            strokeWidth="2.5"
          />
        </>
      )}
    </g>
  );
}

export function Surprise({
  option,
  action,
  moment,
  id,
  reserveSubject,
}: {
  option: PegOption;
  action: SceneAction;
  moment: SceneMoment;
  id: string;
  reserveSubject: boolean;
}) {
  const glyph = option.glyph;
  const Glyph = pegGlyph(glyph);
  const ground = action === 'spill' || action === 'stamp' || action === 'pull';
  const middle = ['smash', 'pop', 'portal', 'beam'].includes(action);
  const x = reserveSubject ? 8 : action === 'pull' ? 108 : ground ? 162 : middle ? 123 : 165;
  const y = reserveSubject ? 78 : ground ? 175 : middle ? 111 : action === 'launch' ? 167 : 84;
  const size = reserveSubject ? 47 : ground ? 52 : middle ? 63 : 53;
  const revealed = moment === 'reveal';
  return (
    <g
      data-scene-consequence={glyph}
      className="peg-story__move"
      opacity={revealed ? 1 : 0}
      transform={
        revealed
          ? 'translate(0 0)'
          : `translate(${x + size / 2} ${y + size}) scale(.1) translate(${-x - size / 2} ${-y - size})`
      }
    >
      <ellipse
        cx={x + size / 2}
        cy={y + size * 0.65}
        rx={size * 0.7}
        ry={size * 0.7}
        fill={`url(#${id}-reveal)`}
      />
      <g filter={`url(#${id}-subject)`}>
        {!reserveSubject && (
          <g data-memory-object={glyph} data-memory-copy="">
            <Glyph
              className="peg-art__subject"
              x={x}
              y={y}
              width={size}
              height={size}
              strokeWidth={1.35}
            />
          </g>
        )}
      </g>
      <path
        d={`m${x - 3} ${y + 8}-5-6m${x + size + 2} ${y + 10} 6-5m${x + size / 2} ${y - 4}v-7`}
        fill="none"
        stroke="#fff8d4"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </g>
  );
}
