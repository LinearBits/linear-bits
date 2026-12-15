import { PegSceneCast, type PegSceneCharacter } from './PegSceneCast';

type Action = 'haul' | 'shove' | 'strike' | 'gust' | 'lift';

const LIFT = new Set([
  'balloon',
  'bubble',
  'kite',
  'plane',
  'jet',
  'zeppelin',
  'rocket',
  'ufo',
  'quadcopter',
  'cloud',
]);
const GUST = new Set([
  'candle',
  'flame',
  'flame-kindling',
  'campfire',
  'leaf',
  'feather',
  'flower',
  'dandelion',
  'wheat',
  'wind',
  'windmill',
]);
const STRIKE = new Set([
  'bell',
  'drum',
  'triangle',
  'gong',
  'piano',
  'guitar',
  'xylophone',
  'anvil',
  'diamond',
  'gem',
  'hex-nut',
  'bricks',
  'brick-wall',
  'sticks',
]);
const SHOVE = new Set([
  'ring',
  'record',
  'life-ring',
  'hula-hoop',
  'bagel',
  'donut',
  'orange',
  'apple',
  'cherry',
  'grape',
  'pumpkin',
  'earth',
  'globe',
  'wheel',
  'car',
  'bike',
  'tricycle',
  'unicycle',
  'snowball',
  'egg',
  'yarn',
  'ball',
  'heart',
]);

export function pegSceneAction(glyph: string, character: PegSceneCharacter): Action {
  if (character === 'buffer') return 'haul';
  if (LIFT.has(glyph) || glyph.startsWith('cloud-circus-')) return 'lift';
  if (GUST.has(glyph)) return 'gust';
  if (STRIKE.has(glyph)) return 'strike';
  if (SHOVE.has(glyph)) return 'shove';
  return 'haul';
}

export function pegSceneSubjectPose(action: Action): string {
  if (action === 'shove') return 'rotate(7 140 200)';
  if (action === 'strike') return 'rotate(-4 142 194)';
  if (action === 'gust') return 'rotate(5 140 201)';
  if (action === 'lift') return 'translate(0 -7) rotate(-4 138 126)';
  return 'rotate(-3 144 202)';
}

function Impact({ x, y, small = false }: { x: number; y: number; small?: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${small ? '.65' : '1'})`} data-scene-contact="impact">
      <path
        d="m0-18 5 11 10-6-4 12 11 4-12 4 2 12-10-7-8 10-1-13-13-1 10-8-8-9 13 2Z"
        fill="#ffda78"
        stroke="#fff9e7"
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      <path
        d="m-20-17-5-6m42 4 7-4m-8 27 7 4"
        stroke="#e99b4f"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </g>
  );
}

function ForceMarks({
  action,
  character,
  glyph,
}: {
  action: Action;
  character: PegSceneCharacter;
  glyph: string;
}) {
  const handX = character === 'bruno' ? 85 : 66;
  const strikeX = 108;
  const strikeY = glyph === 'triangle' ? 172 : 130;
  const fire = ['candle', 'flame', 'flame-kindling', 'campfire'].includes(glyph);
  const gust = fire
    ? 'M64 160C94 152 90 105 132 72M68 165c30-2 30-40 61-53M71 169c29 3 32-17 46-17'
    : 'M56 144q15-19 28-20-10-17 5-27m-27 49q30 1 41-21m-37 24q32 8 45-4';
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      {action === 'haul' ? (
        <>
          <path d="M50 190 130 163q41-14 53-4" stroke="#694a39" strokeWidth="4.8" />
          <path d="M50 189 130 162q41-14 53-4" stroke="#e4bf79" strokeWidth="2.7" />
          <path d="m129 158 6 9m-10-7 6 9M182 155q8 3 3 9" stroke="#f7dca3" strokeWidth="2.7" />
          <path
            d="m172 208 15 5m-12-10 19 6m-7-7 12 3"
            stroke="#64776e"
            strokeWidth="2"
            opacity=".65"
          />
          <path d="m95 157-3-6m15 3 1-6" stroke="#fff5dc" strokeWidth="2.5" />
        </>
      ) : action === 'shove' ? (
        <>
          <path d={`M${handX} 190 94 176`} stroke="#405762" strokeWidth="6" />
          <path d={`M${handX} 188 93 174`} stroke="#d7af70" strokeWidth="3" />
          <Impact x={94} y={173} small />
          <path
            d="M191 164q18 14 9 30m2-37q21 16 10 37"
            stroke="#ffffff"
            strokeWidth="2.4"
            opacity=".8"
          />
          <path d="m179 218 20 3m-10-9 15 3" stroke="#6d7b71" strokeWidth="2" opacity=".7" />
        </>
      ) : action === 'strike' ? (
        <>
          <path d={`M52 192 ${strikeX - 21} ${strikeY - 3}`} stroke="#684c42" strokeWidth="7" />
          <path d={`M51 190 ${strikeX - 23} ${strikeY - 4}`} stroke="#d6a76a" strokeWidth="4" />
          <g transform={`translate(${strikeX - 108} ${strikeY - 130}) rotate(26 85 130)`}>
            <rect
              x="67"
              y="116"
              width="36"
              height="24"
              rx="5"
              fill="#647b92"
              stroke="#344e65"
              strokeWidth="2"
            />
            <path d="M72 118h27v6H72Z" fill="#b8d0dc" />
            <path d="M70 133h30" stroke="#486477" strokeWidth="3" />
          </g>
          <Impact x={strikeX} y={strikeY} />
          <path
            d="M58 110q17-20 36-15m-30 9q15-15 26-12"
            stroke="#ffffff"
            strokeWidth="2.6"
            opacity=".85"
          />
        </>
      ) : action === 'gust' ? (
        <>
          <path d={gust} stroke="#527eaa" strokeWidth="6" opacity=".25" />
          <path d={gust} stroke="#f8ffff" strokeWidth="3.5" />
          <path
            d={fire ? 'M105 103q-8-5-1-11m6 43q8 8 14 1' : 'M76 112q-8-5-1-11m23 50q8 8 14 1'}
            stroke="#c6ecf5"
            strokeWidth="2"
          />
          <path d="m186 107 9-5m-7 20 11 1m-14 14 7 6" stroke="#fff6de" strokeWidth="3" />
        </>
      ) : (
        <>
          <path d="M48 178 129 149l9-18" stroke="#64546f" strokeWidth="4" />
          <path d="M48 177 128 148l9-18" stroke="#fff0bd" strokeWidth="2" />
          <path d="m124 145 7 6m-7-2 9-1" stroke="#e3bc82" strokeWidth="3" />
          <path
            d="m18 211-3 9m20-8-1 12m18-15 2 10"
            stroke="#ffffff"
            strokeWidth="2.5"
            opacity=".8"
          />
          <path
            d="M186 75q12 18 10 32m-2-39q13 22 10 36"
            stroke="#ffffff"
            strokeWidth="2"
            opacity=".6"
          />
        </>
      )}
    </g>
  );
}

export function PegSceneInteraction({
  action,
  character,
  glyph,
  id,
}: {
  action: Action;
  character: PegSceneCharacter;
  glyph: string;
  id: string;
}) {
  const low = character === 'buffer';
  const lift = action === 'lift';
  const angle = action === 'shove' || action === 'gust' ? 11 : action === 'strike' ? -7 : -10;
  const headX = low ? 22 : action === 'shove' || action === 'gust' ? 55 : 30;
  const headY = low ? 171 : lift ? 112 : 124;
  return (
    <g data-scene-cue="location" data-scene-action={action}>
      <ellipse cx="41" cy="226" rx={lift ? 21 : 35} ry={lift ? 5 : 9} fill={`url(#${id}-shade)`} />
      <g
        transform={low ? 'rotate(-7 46 219)' : `rotate(${angle} 39 224)`}
        data-scene-reaction={lift ? 'airborne' : action === 'strike' ? 'recoil' : 'effort'}
      >
        <PegSceneCast
          character={character}
          x={low ? 3 : 14}
          y={low ? 172 : lift ? 114 : 126}
          height={low ? 55 : lift ? 94 : 100}
        />
      </g>
      <ForceMarks action={action} character={character} glyph={glyph} />
      <g transform={`translate(${headX} ${headY})`} data-scene-reaction="surprise">
        <path
          d="m0-10 1-8m8 10 5-7m-21 8-4-6"
          fill="none"
          stroke="#fff6d8"
          strokeWidth="4.4"
          strokeLinecap="round"
        />
        <path
          d="m0-10 1-8m8 10 5-7m-21 8-4-6"
          fill="none"
          stroke="#d78b45"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <path d="M-11 2q-9 6-6 10 6 4 6-10Z" fill="#96d9ed" stroke="#e8fbff" strokeWidth="1" />
      </g>
      {!lift && (
        <path
          d="M10 227q-4-8 3-9 4-6 8 0m-17 10h12m4 3h13"
          fill="none"
          stroke="#fff4d9"
          strokeWidth="2"
          strokeLinecap="round"
          opacity=".8"
        />
      )}
    </g>
  );
}
