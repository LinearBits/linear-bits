import { PegSceneCast } from './PegSceneCast';
import { PegSceneLighting } from './PegSceneBackdrop';
import { MemoryHouseInterior } from './MemoryHouseInterior';
import type { HeartMoment } from './pegHeartStory';
import './memory-alphabet-heart.css';

const HEART_LEFT = 'M12 5C6-2-3 5.5 3.5 12.5L12 21l-1-4 2.1-2.5-2.6-2.7L13 8.8Z';
const HEART_RIGHT = 'M12 5c6-7 15 .5 8.5 7.5L12 21l-1-4 2.1-2.5-2.6-2.7L13 8.8Z';
const LITTLE_HEART = 'M0 7C-19-5-17-19-7-19q5 0 7 5 2-5 7-5C17-19 19-5 0 7Z';

function HeartShell({
  id,
  moment,
  stageOnly,
}: {
  id: string;
  moment: HeartMoment;
  stageOnly: boolean;
}) {
  const split = moment === 'reveal';
  const impact = moment === 'impact';
  return (
    <svg className="peg-art__subject" x="0" y="0" width="240" height="240" viewBox="0 0 240 240">
      {!stageOnly && (
        <g data-scene-depth="workbench">
          <path
            d="m94 192 15-15h90l18 15-16 10h-93Z"
            fill="#d3b690"
            stroke="#8d715a"
            strokeWidth="1.5"
          />
          <path d="M96 193h121v8H96Z" fill="#9e7257" />
          <path d="M104 200v21m101-21v17" stroke="#745b4b" strokeWidth="7" />
          <path d="M102 200v20m100-20v16" stroke="#ba9270" strokeWidth="2" />
        </g>
      )}
      <ellipse cx="151" cy="197" rx="60" ry="8" fill={`url(#${id}-shade)`} />
      <g
        data-heart-whole=""
        opacity={moment === 'windup' ? 1 : 0}
        transform="translate(76 67) scale(5.65)"
      >
        <path
          d="M12 5C6-2-3 5.5 3.5 12.5L12 21l8.5-8.5C27 5.5 18-2 12 5Z"
          transform="translate(.45 .8)"
          fill="#7b314e"
        />
        <path
          d="M12 5C6-2-3 5.5 3.5 12.5L12 21l8.5-8.5C27 5.5 18-2 12 5Z"
          fill={`url(#${id}-heart)`}
          stroke="#ad3a63"
          strokeWidth=".6"
          strokeLinejoin="round"
        />
        <path
          d="M4 9C2 5 6 1 9 5m6-1q5-2 6 3"
          fill="none"
          stroke="#ffd1dc"
          strokeWidth="1"
          strokeLinecap="round"
        />
      </g>
      <g
        className="peg-heart__half"
        data-heart-half="left"
        opacity={moment === 'windup' ? 0 : 1}
        transform={
          split
            ? 'translate(-12 6) rotate(-13 133 177)'
            : impact
              ? 'translate(-2 1) rotate(-3 133 177)'
              : 'translate(0 0)'
        }
      >
        <g transform="translate(76 67) scale(5.65)">
          <path d={HEART_LEFT} transform="translate(.45 .8)" fill="#7b314e" />
          <path
            d={HEART_LEFT}
            fill={`url(#${id}-heart)`}
            stroke="#ad3a63"
            strokeWidth={moment === 'windup' ? 0 : 0.6}
            strokeLinejoin="round"
          />
          <path
            d="M4 9C2 5 6 1 9 5"
            fill="none"
            stroke="#ffd1dc"
            strokeWidth="1.25"
            strokeLinecap="round"
          />
          <path
            d="m12 5 1 3.8-2.5 3 2.6 2.7L11 17l1 4"
            fill="none"
            stroke="#ffe0b0"
            strokeWidth={moment === 'windup' ? '0' : '.6'}
          />
        </g>
      </g>
      <g
        className="peg-heart__half"
        data-heart-half="right"
        opacity={moment === 'windup' ? 0 : 1}
        transform={
          split
            ? 'translate(10 5) rotate(14 164 177)'
            : impact
              ? 'translate(3 0) rotate(4 164 177)'
              : 'translate(0 0)'
        }
      >
        <g transform="translate(76 67) scale(5.65)">
          <path d={HEART_RIGHT} transform="translate(.45 .8)" fill="#7b314e" />
          <path
            d={HEART_RIGHT}
            fill={`url(#${id}-heart-right)`}
            stroke="#ad3a63"
            strokeWidth={moment === 'windup' ? 0 : 0.6}
            strokeLinejoin="round"
          />
          <path
            d="M15 4q5-2 6 3"
            fill="none"
            stroke="#ffc1d2"
            strokeWidth=".65"
            strokeLinecap="round"
          />
        </g>
      </g>
      <g
        className="peg-heart__spare"
        data-heart-spare=""
        opacity={split ? 1 : 0}
        transform={split ? 'translate(144 150)' : 'translate(144 167) scale(.3)'}
      >
        <circle cy="-4" r="30" fill={`url(#${id}-heart-glow)`} />
        <path d={LITTLE_HEART} transform="translate(1 3)" fill="#b87e31" />
        <path d={LITTLE_HEART} fill="#ffd976" stroke="#fff1b8" strokeWidth="1.2" />
        <path
          d="M-9-10q-2-5 3-5"
          fill="none"
          stroke="#fffbea"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="m-22-10-5-3m51 2 4-2M-1-28v-5m-22 28-4 3m50-2 4 3"
          fill="none"
          stroke="#fff8d2"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </g>
      <g
        className="peg-heart__debris"
        opacity={moment === 'windup' ? 0 : 1}
        transform={split ? 'translate(0 9)' : 'translate(0 0)'}
        fill="#f07d96"
        stroke="#a33f63"
        strokeWidth=".8"
      >
        <path d="m122 187 7-1-3 7Z" />
        <path d="m170 183 6 5-6 3Z" />
        <path d="m184 196 6-5 4 7Z" />
        <path d="m102 196 6 3-7 2Z" />
      </g>
    </svg>
  );
}

export function PegHeartScene({
  id,
  moment = 'reveal',
  roomIndex = 0,
  stageOnly = false,
}: {
  id: string;
  moment?: HeartMoment;
  roomIndex?: number;
  stageOnly?: boolean;
}) {
  const hit = moment === 'impact';
  const split = moment === 'reveal';
  return (
    <svg
      className="peg-art__drawing peg-heart-scene"
      viewBox="0 0 240 240"
      data-heart-moment={moment}
      focusable="false"
      aria-hidden
    >
      <PegSceneLighting id={id} />
      <defs>
        <linearGradient id={`${id}-heart`} x2=".8" y2="1">
          <stop stopColor="#ffacc4" />
          <stop offset=".45" stopColor="#fa719a" />
          <stop offset="1" stopColor="#d84071" />
        </linearGradient>
        <linearGradient id={`${id}-heart-right`} x2=".25" y2="1">
          <stop stopColor="#fc91b1" />
          <stop offset="1" stopColor="#be355e" />
        </linearGradient>
        <radialGradient id={`${id}-heart-glow`}>
          <stop stopColor="#fff5b5" stopOpacity=".95" />
          <stop offset="1" stopColor="#ffe797" stopOpacity="0" />
        </radialGradient>
      </defs>
      {!stageOnly && <MemoryHouseInterior roomIndex={roomIndex} id={id} compact />}
      <ellipse cx="141" cy="222" rx="91" ry="16" fill={`url(#${id}-shade)`} />
      <HeartShell id={id} moment={moment} stageOnly={stageOnly} />
      <g data-scene-cue="location" data-scene-action="heart-smash">
        <ellipse cx="44" cy="231" rx="38" ry="8" fill={`url(#${id}-shade)`} />
        <g
          className="peg-heart__character"
          data-scene-reaction={hit ? 'recoil' : split ? 'astonished' : 'effort'}
          transform={
            hit
              ? 'rotate(-15 45 227) translate(-5 0)'
              : split
                ? 'rotate(-5 45 227)'
                : 'rotate(9 45 227)'
          }
        >
          <PegSceneCast character="bruno" x={19} y={132} height={98} />
        </g>
        <g
          className="peg-heart__grip"
          transform={
            moment === 'windup' ? 'translate(24 13)' : hit ? 'translate(4 0)' : 'translate(16 4)'
          }
        >
          <g
            className="peg-heart__hammer"
            data-room-prop="hammer"
            transform={`rotate(${moment === 'windup' ? -42 : hit ? 10 : 65} 64 186)`}
          >
            <path d="m64 188 42-78" stroke="#563d32" strokeWidth="7" strokeLinecap="round" />
            <path d="m63 185 41-76" stroke="#d4a56a" strokeWidth="4" strokeLinecap="round" />
            <path d="m67 177 3 2m0-8 3 2m1-8 3 2" stroke="#805b3f" strokeWidth="1.4" />
            <path
              d="m88 97 34 5 2 21-36-5Z"
              fill="#415768"
              stroke="#2e4457"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <path d="m88 97 5-5 33 5-4 5Z" fill="#c1d4d5" />
            <path d="m122 102 4-5 2 20-4 6Z" fill="#7d9baf" />
            <path d="m92 101 25 4" stroke="#8caeb9" strokeWidth="3" strokeLinecap="round" />
          </g>
        </g>
        <g
          className="peg-heart__impact"
          data-heart-impact=""
          opacity={hit ? 1 : 0}
          transform="translate(130 124)"
        >
          <path
            d="m0-26 7 14 14-9-5 18 18 6-19 5 4 18-17-11-13 15-3-18-19-2 14-12-9-14 19 3Z"
            fill="#fff0b2"
            stroke="#fffbed"
            strokeWidth="2"
          />
          <path
            d="m-24-24-8-8m57 9 10-6m-3 38 10 5"
            stroke="#ffe6a0"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </g>
        <g
          className="peg-heart__reaction"
          transform={hit ? 'translate(30 132)' : 'translate(40 129)'}
        >
          <path d="M0-6v-11" stroke="#fff8ce" strokeWidth="4.7" strokeLinecap="round" />
          <circle r="2" fill="#fff8ce" />
          <path d="m-12-10-4-5m28 5 4-5" stroke="#ffe5a7" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M-15 4q-8 3-7 8 7 5 7-8Z" fill="#9edbea" stroke="#e9f9ee" strokeWidth="1" />
        </g>
        <path
          d="M11 230H4m15 4H8m73-11h8"
          stroke="#f7e8c7"
          strokeWidth="2"
          strokeLinecap="round"
          opacity=".7"
        />
      </g>
      {!stageOnly && (
        <path d="M0 0h240v240H0Z" fill={`url(#${id}-vignette)`} pointerEvents="none" />
      )}
    </svg>
  );
}
