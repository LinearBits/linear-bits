import { memo, useEffect, useState } from 'react';
import { dpCharacterStoryFor } from './dpCharacterStories';

type DpCharacterSceneProps = {
  problemId: string | null;
  title: string;
};

type Animal =
  | 'bee'
  | 'beaver'
  | 'chameleon'
  | 'dog'
  | 'ferret'
  | 'fox'
  | 'frog'
  | 'giraffe'
  | 'goat'
  | 'kangaroo'
  | 'octopus'
  | 'otter'
  | 'owl'
  | 'penguin'
  | 'rabbit'
  | 'raccoon'
  | 'rhino'
  | 'snail';

type ArmPose = 'down' | 'front' | 'up' | 'wide';

function Critter({
  animal,
  x,
  y,
  scale = 1,
  flip = false,
  cape = true,
  arms = 'down',
}: {
  animal: Animal;
  x: number;
  y: number;
  scale?: number;
  flip?: boolean;
  cape?: boolean;
  arms?: ArmPose;
}) {
  const direction = flip ? -1 : 1;
  const transform = `translate(${x} ${y}) scale(${direction * scale} ${scale})`;

  if (animal === 'bee') {
    return (
      <g transform={transform}>
        {cape ? (
          <path
            d="M-5 11C-26 22-28 42-13 48C-2 34 4 23 8 14Z"
            className="dp-character-scene__cape"
          />
        ) : null}
        <ellipse cx="-14" cy="-3" rx="12" ry="20" className="dp-character-scene__ink" />
        <ellipse cx="14" cy="-3" rx="12" ry="20" className="dp-character-scene__ink" />
        <ellipse cx="0" cy="17" rx="18" ry="22" className="dp-character-scene__ink" />
        <path d="M-15 12h30M-15 22h30" className="dp-character-scene__line" />
        <circle cx="-6" cy="10" r="2" className="dp-character-scene__black" />
        <circle cx="6" cy="10" r="2" className="dp-character-scene__black" />
        <path d="M-7 34Q0 39 7 34" className="dp-character-scene__line" />
        <path d="M-6 39v11m12-11v11" className="dp-character-scene__line" />
      </g>
    );
  }

  if (animal === 'snail') {
    return (
      <g transform={transform}>
        {cape ? (
          <path
            d="M11 17C42 15 49 40 32 52C17 47 4 37-6 22Z"
            className="dp-character-scene__cape"
          />
        ) : null}
        <path
          d="M-42 37C-21 13 7 18 26 35H41C49 35 54 43 48 50H-42Z"
          className="dp-character-scene__ink"
        />
        <circle cx="-2" cy="12" r="28" className="dp-character-scene__ink" />
        <path d="M-9 12c19-17 33 7 16 19-15 11-31-7-16-19Z" className="dp-character-scene__line" />
        <path d="M30 31V8m11 23V8" className="dp-character-scene__line" />
        <circle cx="30" cy="4" r="2.3" className="dp-character-scene__black" />
        <circle cx="41" cy="4" r="2.3" className="dp-character-scene__black" />
      </g>
    );
  }

  if (animal === 'octopus') {
    return (
      <g transform={transform}>
        {cape ? (
          <path
            d="M-4 19C-31 36-29 56-13 60C-1 46 7 32 10 20Z"
            className="dp-character-scene__cape"
          />
        ) : null}
        <path d="M-28 18C-28-18 28-18 28 18v26H-28Z" className="dp-character-scene__ink" />
        <circle cx="-9" cy="6" r="2.6" className="dp-character-scene__black" />
        <circle cx="9" cy="6" r="2.6" className="dp-character-scene__black" />
        <path d="M-9 20Q0 27 9 20" className="dp-character-scene__line" />
        {[-24, -16, -8, 0, 8, 16, 24].map((offset) => (
          <path
            key={offset}
            d={`M${offset} 44q${offset < 0 ? -8 : 8} 23 ${offset / 2} 29`}
            className="dp-character-scene__line"
          />
        ))}
      </g>
    );
  }

  if (animal === 'giraffe') {
    return (
      <g transform={transform}>
        {cape ? (
          <path
            d="M-7 37C-37 46-40 72-19 78C-2 62 8 49 13 38Z"
            className="dp-character-scene__cape"
          />
        ) : null}
        <path d="M-15 39V-36C-15-64 18-64 18-35v72H-15Z" className="dp-character-scene__ink" />
        <ellipse cx="2" cy="-49" rx="24" ry="18" className="dp-character-scene__ink" />
        <path d="M-11-64v-12m24 12v-12" className="dp-character-scene__line" />
        <circle cx="-6" cy="-49" r="2.4" className="dp-character-scene__black" />
        <circle cx="8" cy="-49" r="2.4" className="dp-character-scene__black" />
        <circle cx="-5" cy="-22" r="4" className="dp-character-scene__black" />
        <circle cx="8" cy="4" r="4" className="dp-character-scene__black" />
        <path
          d="M-21 38C-36 41-34 56-22 58M20 38C35 41 34 56 22 58"
          className="dp-character-scene__line"
        />
        <path d="M-11 38v34m22-34v34" className="dp-character-scene__line" />
      </g>
    );
  }

  const body = animal === 'penguin' ? 'dp-character-scene__black' : 'dp-character-scene__ink';
  const armsPath =
    arms === 'up'
      ? 'M-15 26C-29 12-26-5-15 4M15 26C29 12 26-5 15 4'
      : arms === 'front'
        ? 'M-15 29C-30 34-24 47-10 44M15 29C30 34 24 47 10 44'
        : arms === 'wide'
          ? 'M-15 26C-35 17-40 37-24 42M15 26C35 17 40 37 24 42'
          : 'M-15 28C-29 25-30 43-19 46M15 28C29 25 30 43 19 46';

  return (
    <g transform={transform}>
      {cape ? (
        <path
          d="M-7 24C-34 36-42 60-25 72C-9 61 3 45 12 29Z"
          className="dp-character-scene__cape"
        />
      ) : null}
      {animal === 'goat' ? (
        <path d="M-13-17c-14-17-2-23 5-9m16 9c7-14 19-8 5 9" className="dp-character-scene__ink" />
      ) : null}
      {animal === 'rabbit' ? (
        <path
          d="M-12-16C-25-49-7-54-3-18m15 2C25-49 7-54 3-18"
          className="dp-character-scene__ink"
        />
      ) : null}
      {animal === 'frog' ? (
        <>
          <circle cx="-11" cy="-19" r="7" className="dp-character-scene__ink" />
          <circle cx="11" cy="-19" r="7" className="dp-character-scene__ink" />
        </>
      ) : null}
      {animal === 'raccoon' ? (
        <path
          d="M-18-8C-7-17 7-17 18-8M-18-8C-9 5 9 5 18-8"
          className="dp-character-scene__black"
        />
      ) : null}
      {animal === 'otter' || animal === 'ferret' ? (
        <path
          d="M-14-14C-28-27-31-3-17 0M14-14C28-27 31-3 17 0"
          className="dp-character-scene__ink"
        />
      ) : null}
      {animal === 'beaver' ? (
        <>
          <circle cx="-11" cy="-18" r="6" className="dp-character-scene__ink" />
          <circle cx="11" cy="-18" r="6" className="dp-character-scene__ink" />
        </>
      ) : null}
      {animal === 'fox' || animal === 'chameleon' ? (
        <path d="M-14-13-15-30-3-21M14-13 15-30 3-21" className="dp-character-scene__ink" />
      ) : null}
      {animal === 'owl' ? (
        <>
          <circle cx="-10" cy="-8" r="9" className="dp-character-scene__ink" />
          <circle cx="10" cy="-8" r="9" className="dp-character-scene__ink" />
        </>
      ) : null}
      {animal === 'rhino' ? (
        <path d="M0-24 14-45 11-19" className="dp-character-scene__ink" />
      ) : null}
      {animal === 'kangaroo' ? (
        <path d="M13 48C41 48 48 70 22 68" className="dp-character-scene__ink" />
      ) : null}
      <circle cx="0" cy="-5" r="19" className="dp-character-scene__ink" />
      <path d="M-15 14C-22 52-14 69 0 69S22 52 15 14Z" className={body} />
      {animal === 'penguin' ? (
        <ellipse cx="0" cy="39" rx="10" ry="21" className="dp-character-scene__belly" />
      ) : null}
      <circle cx="-7" cy="-7" r="2.2" className="dp-character-scene__black" />
      <circle cx="7" cy="-7" r="2.2" className="dp-character-scene__black" />
      {animal === 'penguin' ? (
        <path d="M-5 0 0 5 5 0 0-4Z" className="dp-character-scene__black" />
      ) : (
        <path d="M-4 2Q0 6 4 2" className="dp-character-scene__line" />
      )}
      {animal === 'beaver' ? <path d="M-4 4h8v7h-8Z" className="dp-character-scene__ink" /> : null}
      <path d={armsPath} className="dp-character-scene__line" />
      <path d="M-8 69v8M8 69v8" className="dp-character-scene__line" />
      {animal === 'fox' ? (
        <path d="M15 48C42 49 43 72 21 68" className="dp-character-scene__ink" />
      ) : null}
      {animal === 'raccoon' ? (
        <path
          d="M15 49C39 49 40 71 20 69m4-13 14 4m-17 2 14 4"
          className="dp-character-scene__line"
        />
      ) : null}
      {animal === 'chameleon' ? (
        <path d="M15 48c30 4 26 29 5 19 13-7 12-18 2-20" className="dp-character-scene__line" />
      ) : null}
      {animal === 'beaver' ? (
        <path d="M15 48c31 8 25 29 3 22" className="dp-character-scene__black" />
      ) : null}
      {animal === 'ferret' ? (
        <path d="M14 49c34-3 36 24 10 19" className="dp-character-scene__line" />
      ) : null}
      {animal === 'otter' ? (
        <path d="M15 49c29 0 29 22 8 21" className="dp-character-scene__line" />
      ) : null}
      {cape ? <path d="M0 25v13m-6-6 6 6 6-6" className="dp-character-scene__line" /> : null}
    </g>
  );
}

function Door({
  x,
  y,
  double = false,
  locked = false,
}: {
  x: number;
  y: number;
  double?: boolean;
  locked?: boolean;
}) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path
        d={`M0 92V20Q${double ? 42 : 28} 0 ${double ? 84 : 56} 20v72Z`}
        className="dp-character-scene__ink"
      />
      {double ? <path d="M42 10v82" className="dp-character-scene__line" /> : null}
      <circle cx={double ? 32 : 43} cy="54" r="3" className="dp-character-scene__black" />
      {locked ? (
        <>
          <path d="M22 43v-11c0-18 26-18 26 0v11" className="dp-character-scene__line" />
          <rect x="17" y="41" width="36" height="28" rx="5" className="dp-character-scene__black" />
        </>
      ) : null}
    </g>
  );
}

function House({ x, y, awake = false }: { x: number; y: number; awake?: boolean }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M0 93V42L48 5l48 37v51Z" className="dp-character-scene__ink" />
      <path d="M34 93V59h28v34" className="dp-character-scene__line" />
      <path d="M14 48h18v17H14Zm52 0h18v17H66Z" className="dp-character-scene__line" />
      {awake ? (
        <path
          d="M11 24c10-21 22-21 32 0m11 0c10-21 22-21 32 0"
          className="dp-character-scene__line"
        />
      ) : null}
    </g>
  );
}

function Suitcase({
  x,
  y,
  scale = 1,
  crossed = false,
}: {
  x: number;
  y: number;
  scale?: number;
  crossed?: boolean;
}) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path d="M0 20V7h34v13" className="dp-character-scene__line" />
      <rect x="-9" y="18" width="52" height="35" rx="8" className="dp-character-scene__ink" />
      <path d="M17 18v35" className="dp-character-scene__line" />
      {crossed ? <path d="M-4 23 38 49m0-26L-4 49" className="dp-character-scene__line" /> : null}
    </g>
  );
}

function Coin({ x, y, r = 18 }: { x: number; y: number; r?: number }) {
  return <circle cx={x} cy={y} r={r} className="dp-character-scene__ink" />;
}

function Balloon({ x, y, popped = false }: { x: number; y: number; popped?: boolean }) {
  return popped ? (
    <path d={`M${x - 18} ${y - 18}l36 36m0-36-36 36`} className="dp-character-scene__line" />
  ) : (
    <g>
      <ellipse cx={x} cy={y} rx="23" ry="29" className="dp-character-scene__ink" />
      <path d={`M${x} ${y + 29}v42`} className="dp-character-scene__line" />
    </g>
  );
}

function ClimbingStairs({ twist }: { twist: boolean }) {
  return (
    <>
      <path d="M198 245h82v-36h82v-36h82v-36h82v-36h82" className="dp-character-scene__stair" />
      <Critter animal="rabbit" x={twist ? 426 : 349} y={twist ? 113 : 152} scale={0.9} arms="up" />
      <Critter
        animal="frog"
        x={twist ? 508 : 433}
        y={twist ? 77 : 116}
        scale={0.94}
        flip
        arms="up"
      />
      <Critter
        animal="goat"
        x={twist ? 510 : 617}
        y={twist ? 43 : 31}
        scale={0.92}
        flip
        arms="front"
      />
      {twist ? (
        <path
          d="M365 170C422 103 474 66 504 51m-2 0 13 6-4 14"
          className="dp-character-scene__action"
        />
      ) : (
        <path
          d="M304 178c42-12 69-37 93-70m29 0c40-18 72-44 100-79"
          className="dp-character-scene__action"
        />
      )}
    </>
  );
}

function DecodeWays({ twist }: { twist: boolean }) {
  return (
    <>
      <Door x={318} y={111} />
      <Door x={546} y={98} double />
      <Door x={755} y={111} locked />
      <Critter
        animal="raccoon"
        x={twist ? 567 : 236}
        y={twist ? 95 : 137}
        scale={1.02}
        arms="front"
      />
      <path
        d={
          twist
            ? 'M315 160C403 101 485 107 543 137m-9 0 15 2-9 12'
            : 'M281 173c58-28 87-29 121-16m119 0c56-26 89-20 120 5'
        }
        className="dp-character-scene__action"
      />
      {!twist ? <path d="M727 64l58 58m0-58-58 58" className="dp-character-scene__line" /> : null}
    </>
  );
}

function WordBreak({ twist }: { twist: boolean }) {
  return (
    <>
      <path d="M184 219h638" className="dp-character-scene__line" />
      {[0, 1, 2, 3].map((index) => (
        <circle
          key={index}
          cx={278 + index * 132}
          cy={200}
          r="34"
          className="dp-character-scene__ink"
        />
      ))}
      <Critter
        animal="otter"
        x={twist ? 535 : 285}
        y={twist ? 104 : 127}
        scale={1.06}
        arms="front"
      />
      {twist ? (
        <path d="M316 185h128l20-21 22 21h109" className="dp-character-scene__ink" />
      ) : (
        <path d="M320 184h258l-13-29h45l-13 29h170" className="dp-character-scene__ink" />
      )}
      <path
        d={twist ? 'M367 157c48-55 105-61 148-33m-8 0 13 7-8 11' : 'M328 155c85-67 173-70 254-26'}
        className="dp-character-scene__action"
      />
      {!twist ? <path d="M556 156l29 29m0-29-29 29" className="dp-character-scene__line" /> : null}
    </>
  );
}

function Knapsack({ twist }: { twist: boolean }) {
  return (
    <>
      {[0, 1, 2, 3].map((index) => (
        <rect
          key={index}
          x={318 + index * 91}
          y="84"
          width="68"
          height="126"
          rx="10"
          className="dp-character-scene__ink"
        />
      ))}
      <Critter
        animal="kangaroo"
        x={twist ? 670 : 325}
        y={twist ? 88 : 122}
        scale={1.02}
        flip={twist}
        arms="front"
      />
      <Suitcase x={twist ? 579 : 433} y={twist ? 137 : 154} scale={0.88} crossed={!twist} />
      <path
        d={twist ? 'M724 172C676 228 573 228 490 191m8 1-16-3 7-14' : 'M372 171c63-45 123-44 184-4'}
        className="dp-character-scene__action"
      />
      {twist ? <path d="M523 130l44 44m0-44-44 44" className="dp-character-scene__line" /> : null}
    </>
  );
}

function CoinChange({ twist }: { twist: boolean }) {
  return (
    <>
      <Critter animal="penguin" x={315} y={121} scale={1.1} arms="front" />
      {[0, 1, 2, 3].map((index) => (
        <Coin key={index} x={440 + index * 88} y={twist ? 164 - index * 28 : 182} r={17} />
      ))}
      <path d="M414 211h333" className="dp-character-scene__line" />
      {twist ? (
        <>
          <path
            d="M732 76c22-28 53 2 28 24-25 22 8 48 30 19"
            className="dp-character-scene__line"
          />
          <path d="M748 100c-16 12-17 36 2 46" className="dp-character-scene__line" />
        </>
      ) : (
        <path
          d="M390 176c37-50 89-61 128-41m-7 0 14 7-8 13"
          className="dp-character-scene__action"
        />
      )}
      <path d="M294 199c26-30 55-43 94-44" className="dp-character-scene__line" />
    </>
  );
}

function HouseRobber({ twist }: { twist: boolean }) {
  return (
    <>
      <House x={258} y={122} awake={twist} />
      <House x={458} y={122} awake={!twist} />
      <House x={658} y={122} awake={twist} />
      <Critter
        animal="raccoon"
        x={twist ? 708 : 458}
        y={twist ? 119 : 114}
        scale={0.95}
        flip={twist}
        arms="front"
      />
      {twist ? (
        <path
          d="M343 189c72-55 148-55 225 0m7 0c61-54 126-54 186 0"
          className="dp-character-scene__action"
        />
      ) : (
        <path
          d="M499 102c33-46 71-46 104 0m-7 0 13 8-9 10"
          className="dp-character-scene__action"
        />
      )}
      {!twist ? <path d="M420 105l65 65m0-65-65 65" className="dp-character-scene__line" /> : null}
    </>
  );
}

function Partition({ twist }: { twist: boolean }) {
  return (
    <>
      <path d={`M300 189h398${twist ? '' : 'l-23 22H323Z'}`} className="dp-character-scene__ink" />
      <path d="M499 188v44m-31 0h62" className="dp-character-scene__line" />
      <Critter animal="beaver" x={348} y={102} scale={0.95} arms="front" />
      <Critter animal="beaver" x={650} y={102} scale={0.95} flip arms="front" />
      <Suitcase x={twist ? 369 : 331} y={twist ? 160 : 146} scale={0.72} />
      <Suitcase x={twist ? 590 : 650} y={twist ? 160 : 136} scale={0.72} />
      {twist ? (
        <path d="M498 67c25 18 28 47 2 63-25-16-23-45-2-63Z" className="dp-character-scene__ink" />
      ) : (
        <path d="M489 74l22 22m0-22-22 22" className="dp-character-scene__line" />
      )}
    </>
  );
}

function UniquePaths({ twist }: { twist: boolean }) {
  return (
    <>
      {[0, 1, 2].flatMap((row) =>
        [0, 1, 2].map((col) => (
          <rect
            key={`${row}-${col}`}
            x={406 + col * 65}
            y={74 + row * 58}
            width="52"
            height="46"
            rx="8"
            className="dp-character-scene__ink"
          />
        )),
      )}
      <Critter animal="bee" x={twist ? 487 : 438} y={twist ? 32 : 45} scale={0.8} arms="front" />
      <Critter animal="bee" x={twist ? 371 : 347} y={twist ? 118 : 153} scale={0.8} arms="front" />
      <path d="M493 113v44m-42-22h43" className="dp-character-scene__action" />
      <path
        d={
          twist
            ? 'M517 135c28 15 31 52 4 66-27-14-29-49-4-66Z'
            : 'M516 147c18 12 18 38 0 49-18-11-18-37 0-49Z'
        }
        className="dp-character-scene__ink"
      />
      <path d="M516 162v33m-16-16h32" className="dp-character-scene__line" />
    </>
  );
}

function MinimumPathSum({ twist }: { twist: boolean }) {
  return (
    <>
      <Critter
        animal="snail"
        x={twist ? 604 : 316}
        y={twist ? 134 : 142}
        scale={0.94}
        arms="front"
      />
      <path d="M248 210H768" className="dp-character-scene__line" />
      {[0, 1, 2, 3].map((index) => (
        <path
          key={index}
          d={`M${399 + index * 93} 210c-18-30 20-46 39-21 15 20-4 42-39 21Z`}
          className="dp-character-scene__ink"
        />
      ))}
      <path
        d={
          twist
            ? 'M356 176C424 109 514 109 590 161m-7 0 14 4-8 13'
            : 'M354 179c57-55 110-55 160-4m19-3c52-40 105-39 161 3'
        }
        className="dp-character-scene__action"
      />
      {twist ? (
        <path d="M514 103l24-36 24 36" className="dp-character-scene__ink" />
      ) : (
        <path d="M507 82l48 48m0-48-48 48" className="dp-character-scene__line" />
      )}
    </>
  );
}

function MaximalSquare({ twist }: { twist: boolean }) {
  const blocks = twist
    ? [
        [420, 113],
        [477, 113],
        [420, 170],
        [477, 170],
      ]
    : [
        [420, 170],
        [477, 170],
        [477, 113],
      ];
  return (
    <>
      {blocks.map(([x, y]) => (
        <rect
          key={`${x}-${y}`}
          x={x}
          y={y}
          width="50"
          height="50"
          rx="7"
          className="dp-character-scene__ink"
        />
      ))}
      <Critter animal="rabbit" x={361} y={112} scale={0.86} arms="front" />
      <Critter animal="rabbit" x={542} y={104} scale={0.86} flip arms="front" />
      <Critter animal="rabbit" x={544} y={181} scale={0.74} flip arms="up" />
      {twist ? (
        <path d="M413 91c48-46 98-44 147 1" className="dp-character-scene__action" />
      ) : (
        <path
          d="M385 148c22-39 42-51 70-54m70 3c28 7 44 23 55 47"
          className="dp-character-scene__action"
        />
      )}
    </>
  );
}

function Lcs({ twist }: { twist: boolean }) {
  return (
    <>
      <Critter animal="fox" x={334} y={118} scale={1.05} arms="front" />
      <Critter animal="octopus" x={673} y={121} scale={1.03} flip arms="wide" />
      <path
        d="M383 116C454 43 546 43 624 116M383 150C457 223 552 222 624 150"
        className="dp-character-scene__line"
      />
      <path
        d={
          twist
            ? 'M410 121C456 97 500 96 541 124m-2 0 17-12m-17 12 16 12'
            : 'M410 149C454 123 498 123 541 149m2 0 17-12m-17 12 16 12'
        }
        className="dp-character-scene__action"
      />
      <circle
        cx={twist ? 546 : 500}
        cy={twist ? 124 : 149}
        r="17"
        className="dp-character-scene__ink"
      />
    </>
  );
}

function EditDistance({ twist }: { twist: boolean }) {
  return (
    <>
      <Critter animal="chameleon" x={300} y={121} scale={1.02} arms="front" />
      <Critter animal="fox" x={483} y={124} scale={0.94} cape={false} />
      <Critter animal="rabbit" x={682} y={124} scale={0.94} cape={false} flip />
      {twist ? (
        <>
          <path
            d="M390 102c20-32 46-32 68 0m95 0c20-32 46-32 68 0"
            className="dp-character-scene__action"
          />
          <path d="M479 196l30-30m-30 0 30 30" className="dp-character-scene__line" />
          <path d="M649 183l22-34 22 34" className="dp-character-scene__ink" />
        </>
      ) : (
        <>
          <path d="M385 147h59m92 0h62" className="dp-character-scene__line" />
          <circle cx="506" cy="147" r="22" className="dp-character-scene__ink" />
        </>
      )}
      <path d="M246 207h515" className="dp-character-scene__line" />
    </>
  );
}

function Palindromes({ twist }: { twist: boolean }) {
  return (
    <>
      <Critter animal="owl" x={335} y={122} scale={1.05} arms="front" />
      <Critter animal="owl" x={668} y={122} scale={1.05} flip arms="front" />
      <path
        d="M397 86C461 39 542 39 607 86M397 180C461 227 542 227 607 180"
        className="dp-character-scene__line"
      />
      {twist ? (
        <>
          <Critter animal="owl" x={478} y={148} scale={0.44} cape={false} />
          <Critter animal="owl" x={522} y={148} scale={0.44} flip cape={false} />
          <path d="M407 129c61-37 129-37 190 0" className="dp-character-scene__action" />
        </>
      ) : (
        <path d="M418 129c28-24 61-31 82-31s54 7 82 31" className="dp-character-scene__action" />
      )}
    </>
  );
}

function BurstBalloons({ twist }: { twist: boolean }) {
  return (
    <>
      <Critter animal="octopus" x={500} y={159} scale={1.04} arms="up" />
      <Balloon x={348} y={88} popped={twist} />
      <Balloon x={500} y={61} />
      <Balloon x={652} y={88} popped={twist} />
      {twist ? (
        <>
          <path d="M468 31l32-30 32 30-32 28Z" className="dp-character-scene__ink" />
          <path
            d="M387 146c38 30 70 39 110 39s73-9 116-39"
            className="dp-character-scene__action"
          />
        </>
      ) : (
        <path
          d="M380 129c38-45 91-58 147-31m-4 0 15 5-9 12"
          className="dp-character-scene__action"
        />
      )}
    </>
  );
}

function Lis({ twist }: { twist: boolean }) {
  return (
    <>
      <Critter
        animal="giraffe"
        x={twist ? 379 : 341}
        y={twist ? 133 : 150}
        scale={0.72}
        cape={false}
      />
      <Critter
        animal="giraffe"
        x={twist ? 508 : 500}
        y={twist ? 91 : 114}
        scale={1.02}
        cape={false}
      />
      <Critter
        animal="giraffe"
        x={twist ? 660 : 679}
        y={twist ? 37 : 69}
        scale={1.3}
        cape={false}
      />
      <Critter
        animal="rhino"
        x={twist ? 812 : 259}
        y={twist ? 142 : 143}
        scale={0.8}
        flip={!twist}
        cape={false}
      />
      <path d="M249 224h555" className="dp-character-scene__line" />
      {twist ? (
        <path
          d="M398 168c35-33 66-52 96-66m46 0c36-29 68-47 103-67"
          className="dp-character-scene__action"
        />
      ) : (
        <path d="M290 181c116-75 240-80 369-40" className="dp-character-scene__action" />
      )}
      <circle cx={twist ? 828 : 204} cy="72" r="24" className="dp-character-scene__ink" />
      <path d={`M${twist ? 828 : 204} 58v16l11 8`} className="dp-character-scene__line" />
    </>
  );
}

function StockCooldown({ twist }: { twist: boolean }) {
  return (
    <>
      {[0, 1, 2].map((index) => (
        <rect
          key={index}
          x={307 + index * 132}
          y="70"
          width="106"
          height="143"
          rx="13"
          className="dp-character-scene__ink"
        />
      ))}
      <Critter
        animal="ferret"
        x={twist ? 569 : 357}
        y={twist ? 119 : 119}
        scale={0.9}
        arms="front"
      />
      <path
        d={
          twist
            ? 'M399 140c49 42 96 42 151 0m18 0c49 42 95 42 149 0'
            : 'M397 140c50-42 98-42 151 0m17 0c50-42 99-42 151 0'
        }
        className="dp-character-scene__action"
      />
      {twist ? (
        <>
          <path d="M607 100l27-27 27 27-27 29Z" className="dp-character-scene__ink" />
          <path d="M619 102h30m-15-15v30" className="dp-character-scene__line" />
        </>
      ) : (
        <path d="M473 84c21-30 45-30 66 0" className="dp-character-scene__line" />
      )}
    </>
  );
}

function PersonalScene({ twist }: { twist: boolean }) {
  return (
    <>
      <Critter animal="fox" x={twist ? 434 : 356} y={twist ? 115 : 122} scale={1.05} arms="front" />
      <Critter
        animal="rabbit"
        x={twist ? 572 : 649}
        y={twist ? 115 : 122}
        scale={1.05}
        flip
        arms="front"
      />
      <path
        d={twist ? 'M451 136c37-53 76-53 117 0m-7 0 16 4-10 13' : 'M401 169c56-51 138-51 197 0'}
        className="dp-character-scene__action"
      />
      <path d="M455 205l45-35 45 35-45 34Z" className="dp-character-scene__ink" />
      <path d="M481 205h38m-19-19v38" className="dp-character-scene__line" />
    </>
  );
}

function Scene({ id, twist }: { id: string | null; twist: boolean }) {
  if (id === 'climbing-stairs') return <ClimbingStairs twist={twist} />;
  if (id === 'decode-ways') return <DecodeWays twist={twist} />;
  if (id === 'word-break') return <WordBreak twist={twist} />;
  if (id === 'zero-one-knapsack') return <Knapsack twist={twist} />;
  if (id === 'coin-change') return <CoinChange twist={twist} />;
  if (id === 'house-robber') return <HouseRobber twist={twist} />;
  if (id === 'partition-equal-subset-sum') return <Partition twist={twist} />;
  if (id === 'unique-paths') return <UniquePaths twist={twist} />;
  if (id === 'minimum-path-sum') return <MinimumPathSum twist={twist} />;
  if (id === 'maximal-square') return <MaximalSquare twist={twist} />;
  if (id === 'longest-common-subsequence') return <Lcs twist={twist} />;
  if (id === 'edit-distance') return <EditDistance twist={twist} />;
  if (id === 'count-palindromic-substrings') return <Palindromes twist={twist} />;
  if (id === 'burst-balloons') return <BurstBalloons twist={twist} />;
  if (id === 'longest-increasing-subsequence') return <Lis twist={twist} />;
  if (id === 'stock-with-cooldown') return <StockCooldown twist={twist} />;
  return <PersonalScene twist={twist} />;
}

function DpCharacterSceneBody({ problemId, title }: DpCharacterSceneProps) {
  const [twist, setTwist] = useState(false);
  const story = problemId ? dpCharacterStoryFor(problemId) : null;

  useEffect(() => setTwist(false), [problemId]);

  const narration = story
    ? twist
      ? story.twist
      : story.setup
    : twist
      ? 'Two caped animals meet at a shared memory clue.'
      : 'Two caped animals prepare a personal memory clue.';

  return (
    <button
      tabIndex={0}
      className="dp-character-scene-card"
      type="button"
      data-beat={twist ? 'twist' : 'setup'}
      data-story-id={problemId ?? 'personal'}
      aria-pressed={twist}
      aria-label={`${title}: ${narration} Activate to ${twist ? 'return to the setup' : 'reveal the consequence'}.`}
      onClick={() => setTwist((current) => !current)}
    >
      <svg
        className="dp-character-scene"
        data-dp-character-scene={problemId ?? 'personal'}
        viewBox="120 0 760 286"
        aria-hidden="true"
        focusable="false"
      >
        <Scene id={problemId} twist={twist} />
      </svg>
      <span className="dp-character-scene-card__caption">Super animal</span>
      <span className="dp-character-scene-card__announcement" aria-live="polite">
        {narration}
      </span>
    </button>
  );
}

/** Memoized: the DP page's note composer re-renders it on every keystroke. */
export const DpCharacterScene = memo(DpCharacterSceneBody);
