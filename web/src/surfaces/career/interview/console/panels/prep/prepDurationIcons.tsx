/**
 * Custom duration glyphs for the prep loop picker. Each clock shows where the
 * hands land after that many minutes from 12:00, with a progress arc scaled to
 * the 90-minute ceiling so longer sessions read visually fuller.
 */
import type { ComponentType, ReactNode } from 'react';
import { cn } from '@/lib/utils/cn';

const MAX_MINUTES = 90;

type DurationIconProps = {
  className?: string;
};

function IconFrame({
  children,
  className,
}: {
  children: ReactNode;
  className?: string | undefined;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
      className={cn('h-[22px] w-[22px]', className)}
    >
      {children}
    </svg>
  );
}

function polar(cx: number, cy: number, r: number, degrees: number): [number, number] {
  const rad = ((degrees - 90) * Math.PI) / 180;
  return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)];
}

function arcPath(cx: number, cy: number, r: number, sweepDeg: number): string {
  const start = polar(cx, cy, r, 0);
  const end = polar(cx, cy, r, sweepDeg);
  const large = sweepDeg > 180 ? 1 : 0;
  return `M ${start[0]} ${start[1]} A ${r} ${r} 0 ${large} 1 ${end[0]} ${end[1]}`;
}

function clockHands(minutes: number) {
  const hour = Math.floor(minutes / 60);
  const minute = minutes % 60;
  const minuteAngle = (minute / 60) * 360;
  const hourAngle = ((hour + minute / 60) / 12) * 360;
  const [mx, my] = polar(12, 12, 5.25, minuteAngle);
  const [hx, hy] = polar(12, 12, 3.5, hourAngle);
  return { mx, my, hx, hy };
}

function DurationClock({
  minutes,
  accent,
  className,
}: DurationIconProps & { minutes: number; accent?: ReactNode }) {
  const sweep = (minutes / MAX_MINUTES) * 360;
  const { mx, my, hx, hy } = clockHands(minutes);

  return (
    <IconFrame className={className}>
      <circle
        cx="12"
        cy="12"
        r="9.25"
        stroke="currentColor"
        strokeOpacity={0.14}
        strokeWidth="1.25"
      />
      <path
        d={arcPath(12, 12, 9.25, sweep)}
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeOpacity={0.92}
      />
      {[0, 90, 180, 270].map((deg) => {
        const [x1, y1] = polar(12, 12, 7.6, deg);
        const [x2, y2] = polar(12, 12, 8.35, deg);
        return (
          <line
            key={deg}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke="currentColor"
            strokeOpacity={0.28}
            strokeWidth="1"
            strokeLinecap="round"
          />
        );
      })}
      <line
        x1="12"
        y1="12"
        x2={hx}
        y2={hy}
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeOpacity={0.72}
      />
      <line
        x1="12"
        y1="12"
        x2={mx}
        y2={my}
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
      <circle cx="12" cy="12" r="1.35" fill="currentColor" />
      {accent}
    </IconFrame>
  );
}

/** 30m — quick sprint: a third of the ring, minute hand at six. */
function PrepDuration30Icon(props: DurationIconProps) {
  const sweep = (30 / MAX_MINUTES) * 360;
  const { mx, my, hx, hy } = clockHands(30);
  const [ax, ay] = polar(12, 12, 10.8, sweep);

  return (
    <IconFrame className={props.className}>
      <circle
        cx="12"
        cy="12"
        r="9.25"
        stroke="currentColor"
        strokeOpacity={0.14}
        strokeWidth="1.25"
      />
      <path
        d={arcPath(12, 12, 9.25, sweep)}
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeDasharray="3.5 2.2"
      />
      {[0, 180].map((deg) => {
        const [x1, y1] = polar(12, 12, 7.6, deg);
        const [x2, y2] = polar(12, 12, 8.35, deg);
        return (
          <line
            key={deg}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke="currentColor"
            strokeOpacity={0.28}
            strokeWidth="1"
            strokeLinecap="round"
          />
        );
      })}
      <line
        x1="12"
        y1="12"
        x2={hx}
        y2={hy}
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeOpacity={0.72}
      />
      <line
        x1="12"
        y1="12"
        x2={mx}
        y2={my}
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
      <circle cx="12" cy="12" r="1.35" fill="currentColor" />
      <circle cx={ax} cy={ay} r="1.05" fill="currentColor" fillOpacity={0.72} />
      <path
        d={`M ${ax + 1.4} ${ay - 0.4} l 2.2 -0.9 M ${ax + 1.2} ${ay + 0.55} l 1.85 1.05`}
        stroke="currentColor"
        strokeOpacity={0.5}
        strokeWidth="0.9"
        strokeLinecap="round"
      />
    </IconFrame>
  );
}

/** 45m — balanced half-ring sweep, minute hand at nine. */
function PrepDuration45Icon(props: DurationIconProps) {
  const [x1, y1] = polar(12, 12, 10.4, 38);
  const [x2, y2] = polar(12, 12, 10.4, 52);
  return (
    <DurationClock
      {...props}
      minutes={45}
      accent={
        <>
          <path
            d={`M ${x1} ${y1} A 10.4 10.4 0 0 1 ${x2} ${y2}`}
            stroke="currentColor"
            strokeOpacity={0.35}
            strokeWidth="1"
            strokeLinecap="round"
          />
          <circle cx="12" cy="3.35" r="0.65" fill="currentColor" fillOpacity={0.45} />
        </>
      }
    />
  );
}

/** 60m — full hour: two-thirds ring, hands back on the hour. */
function PrepDuration60Icon(props: DurationIconProps) {
  return (
    <DurationClock
      {...props}
      minutes={60}
      accent={
        <>
          <circle
            cx="12"
            cy="12"
            r="6.75"
            stroke="currentColor"
            strokeOpacity={0.16}
            strokeWidth="0.85"
            strokeDasharray="1.6 2.4"
          />
          <circle cx="12" cy="2.95" r="0.75" fill="currentColor" fillOpacity={0.55} />
        </>
      }
    />
  );
}

/** 90m — deep session: complete ring with an outer orbit trace. */
function PrepDuration90Icon(props: DurationIconProps) {
  const { mx, my, hx, hy } = clockHands(90);
  return (
    <IconFrame className={props.className}>
      <circle
        cx="12"
        cy="12"
        r="10.15"
        stroke="currentColor"
        strokeOpacity={0.12}
        strokeWidth="0.85"
        strokeDasharray="2.5 2.2"
      />
      <circle
        cx="12"
        cy="12"
        r="9.25"
        stroke="currentColor"
        strokeOpacity={0.14}
        strokeWidth="1.25"
      />
      <path
        d={arcPath(12, 12, 9.25, 360)}
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
      {[0, 60, 120, 180, 240, 300].map((deg) => {
        const [x1, y1] = polar(12, 12, 7.6, deg);
        const [x2, y2] = polar(12, 12, 8.35, deg);
        return (
          <line
            key={deg}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke="currentColor"
            strokeOpacity={0.24}
            strokeWidth="1"
            strokeLinecap="round"
          />
        );
      })}
      <line
        x1="12"
        y1="12"
        x2={hx}
        y2={hy}
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeOpacity={0.72}
      />
      <line
        x1="12"
        y1="12"
        x2={mx}
        y2={my}
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
      <circle cx="12" cy="12" r="1.35" fill="currentColor" />
      <circle cx="12" cy="2.75" r="0.85" fill="currentColor" fillOpacity={0.42} />
    </IconFrame>
  );
}

export const PREP_DURATION_META: Record<
  30 | 45 | 60 | 90,
  { Icon: ComponentType<DurationIconProps> }
> = {
  30: { Icon: PrepDuration30Icon },
  45: { Icon: PrepDuration45Icon },
  60: { Icon: PrepDuration60Icon },
  90: { Icon: PrepDuration90Icon },
};
