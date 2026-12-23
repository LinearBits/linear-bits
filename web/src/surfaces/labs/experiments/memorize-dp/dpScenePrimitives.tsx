export type Animal =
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

export type ArmPose = 'down' | 'front' | 'up' | 'wide';

export function Critter({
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

export function Door({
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

export function House({ x, y, awake = false }: { x: number; y: number; awake?: boolean }) {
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

export function Suitcase({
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

export function Coin({ x, y, r = 18 }: { x: number; y: number; r?: number }) {
  return <circle cx={x} cy={y} r={r} className="dp-character-scene__ink" />;
}

export function Balloon({ x, y, popped = false }: { x: number; y: number; popped?: boolean }) {
  return popped ? (
    <path d={`M${x - 18} ${y - 18}l36 36m0-36-36 36`} className="dp-character-scene__line" />
  ) : (
    <g>
      <ellipse cx={x} cy={y} rx="23" ry="29" className="dp-character-scene__ink" />
      <path d={`M${x} ${y + 29}v42`} className="dp-character-scene__line" />
    </g>
  );
}
