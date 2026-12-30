import { useId } from 'react';

/** An isometric terminal on a stack of squared-paper problem sheets. */
export function PracticeIllustration() {
  const grid = useId();
  return (
    <svg
      className="practice-illustration"
      viewBox="0 -23 480 268"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <pattern id={grid} patternUnits="userSpaceOnUse" width="14" height="14">
          <path d="M14 0H0V14" fill="none" stroke="#647c72" strokeWidth=".65" />
        </pattern>
      </defs>
      <g transform="matrix(1 -.25 .92 .53 65 153)">
        <rect x="2" y="14" width="251" height="138" rx="4" fill="#122e28" opacity=".5" />
        {[8, 4, 0].map((y) => (
          <rect
            key={y}
            x="0"
            y={y}
            width="249"
            height="138"
            rx="4"
            fill="#e6e4c6"
            stroke="#374e46"
            strokeWidth="1.6"
          />
        ))}
        <rect x="6" y="5" width="237" height="126" fill={`url(#${grid})`} />
        <path d="M18 10V129" stroke="#cb866d" strokeWidth="1.5" />
      </g>
      <g transform="matrix(1 -.25 .83 .53 103 148)" stroke="#192d31" strokeLinejoin="round">
        <rect y="10" width="204" height="100" rx="8" fill="#6b83a9" strokeWidth="3" />
        <rect width="204" height="100" rx="8" fill="#adc6ee" strokeWidth="3" />
        <rect x="15" y="14" width="175" height="47" rx="4" fill="#5e7693" strokeWidth="2" />
        {[0, 1, 2].map((row) =>
          Array.from({ length: 11 }, (_, key) => (
            <rect
              key={row * 11 + key}
              x={21 + key * 15}
              y={18 + row * 13}
              width="12"
              height="9"
              rx="1.6"
              fill={key === 10 ? '#f6a27a' : '#e4e4d4'}
              strokeWidth="1.3"
            />
          )),
        )}
        <rect x="82" y="69" width="51" height="18" rx="3" fill="#c3d5ee" strokeWidth="1.6" />
        <path d="M14 88h18m-18-4h18" strokeWidth="1.4" />
      </g>
      <g transform="matrix(1 -.25 .13 1 90 42)" stroke="#192d31" strokeLinejoin="round">
        <rect x="5" y="-3" width="204" height="109" rx="7" fill="#767db5" strokeWidth="3" />
        <rect width="204" height="109" rx="7" fill="#b9ccef" strokeWidth="3" />
        <rect x="10" y="9" width="184" height="89" rx="4" fill="#16392e" strokeWidth="2" />
        <g fill="none" stroke="#bce9aa" strokeWidth="2.2" strokeLinecap="round">
          <path d="m22 24 4 3-4 4m10 0h10m-20 12h20m6 0h22m-42 8h15m6 0h31m-52 8h32m-38 14h19" />
          <path d="m106 49 24-18 33 8m-33-8 5 33m-29-15 29 15 28-25m-28 25 30 12" opacity=".8" />
        </g>
        {[
          [106, 49],
          [130, 31],
          [163, 39],
          [135, 64],
          [165, 76],
        ].map(([x, y], i) => (
          <circle
            key={x}
            cx={x}
            cy={y}
            r="4.5"
            fill={i === 3 ? '#ff9d73' : '#c2edb0'}
            stroke="#16392e"
            strokeWidth="1.5"
          />
        ))}
        <path d="M19 85h6" stroke="#f7a67c" strokeWidth="3" />
        <circle cx="103" cy="4.5" r="1.2" fill="#192d31" stroke="none" />
      </g>
      <g transform="rotate(-17 364 143)" stroke="#303b38" strokeWidth="1.6" strokeLinejoin="round">
        <path d="M330 138h88l13 3.5-13 3.5h-88z" fill="#f2c18f" />
        <path d="M330 138h81v7h-81z" fill="#e98159" />
        <path d="M332 141.5h79m13-2 7 2-7 2" fill="#354b40" />
        <path d="M330 138h9v7h-9z" fill="#e8dac1" />
      </g>
    </svg>
  );
}

const STEPS = [0, 1, 2, 3, 4, 5];

export function CompanyCover({ variant }: { variant: number }) {
  return (
    <svg
      className="practice-company-cover"
      viewBox="0 0 300 110"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
    >
      <g fill="none" stroke="currentColor" strokeWidth="1.2" opacity=".18">
        <path
          d="m-40 90 220-127m-165 162 233-135m-104 146 224-130M34-20l253 146m-190-150 241 140"
          strokeDasharray="2.5 4"
        />
      </g>
      {variant % 4 === 0 && (
        <g
          transform="translate(159 82)"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinejoin="round"
        >
          {STEPS.map((i) => (
            <g key={i} transform={`translate(${i * 15} ${-i * 8})`}>
              <path d="m0 0 22 12 26-15v-30L26-45 0-30z" fill="var(--cover-shadow)" />
              <path d="m0-30 22 12 26-15-22-12z" fill="var(--cover-light)" />
              <path d="m0-30 22 12v30L0 0z" fill="var(--cover-mid)" />
            </g>
          ))}
        </g>
      )}
      {variant % 4 === 1 && (
        <g transform="translate(202 56) rotate(-28)" stroke="currentColor" strokeWidth="1.4">
          {STEPS.map((i) => (
            <ellipse key={i} cx={i * 6} cy={i * 0.8} rx="23" ry="47" fill="var(--cover-mid)" />
          ))}
          <ellipse cx="30" cy="4" rx="13" ry="30" fill="var(--cover-shadow)" />
          <ellipse cx="34" cy="5" rx="8" ry="21" fill="var(--cover-light)" />
        </g>
      )}
      {variant % 4 === 2 && (
        <g
          transform="translate(210 72)"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinejoin="round"
        >
          {[3, 2, 1, 0].map((i) => (
            <g key={i} transform={`translate(${i * 2} ${(i - 3) * 12})`}>
              <path d="m-49 5 48 25L55 2v8l-56 29-48-25z" fill="var(--cover-shadow)" />
              <path
                d="m-49 5 55-29L55 2-1 30z"
                fill={i % 2 ? 'var(--cover-light)' : 'var(--cover-mid)'}
              />
              <path d="m-30 4 24-12m-16 16 37-19" strokeWidth="1.2" />
            </g>
          ))}
        </g>
      )}
      {variant % 4 === 3 && (
        <g transform="translate(204 52) rotate(16)" stroke="currentColor" strokeWidth="1.6">
          {[-43, -27, -11, 5, 21, 37].map((x, i) => (
            <g key={x}>
              <path d={`M${x} 34q8 5 15 0V${12 - i * 8}h-15z`} fill="var(--cover-mid)" />
              <ellipse cx={x + 7.5} cy={12 - i * 8} rx="7.5" ry="4" fill="var(--cover-light)" />
            </g>
          ))}
        </g>
      )}
    </svg>
  );
}
