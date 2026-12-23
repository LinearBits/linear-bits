export interface LocusHotspot {
  id: number;
  label: string;
  xPct: number;
  yPct: number;
  mnemonic: string;
  rule: string;
}

export const DEFAULT_LOCI: LocusHotspot[] = [
  {
    id: 1,
    label: 'Entrance Arch',
    xPct: 22,
    yPct: 40,
    mnemonic: 'Two couriers stand poised at opposite sides of the ancient marble gate.',
    rule: 'Initialize pointers at left = 0 and right = n - 1.',
  },
  {
    id: 2,
    label: 'Center Scales',
    xPct: 50,
    yPct: 55,
    mnemonic: 'A grand brass scale balances the sum of values carried by the two walkers.',
    rule: 'Compute sum = arr[left] + arr[right] and compare with target.',
  },
  {
    id: 3,
    label: 'The Converging Pillars',
    xPct: 78,
    yPct: 42,
    mnemonic:
      'If the scale dips low, the left walker advances; if heavy, the right walker retreats.',
    rule: 'sum < target ? left++ : right--; terminates when left >= right.',
  },
];

export function SceneRadarSvg({
  svgId,
  activeLocus,
}: {
  svgId: string;
  activeLocus: LocusHotspot;
}) {
  const cx = (activeLocus.xPct / 100) * 500;
  const cy = (activeLocus.yPct / 100) * 240;

  return (
    <div className="relative h-full w-full">
      <svg
        className="h-full w-full select-none"
        viewBox="0 0 500 240"
        preserveAspectRatio="xMidYMid slice"
      >
        <defs>
          <pattern id={`${svgId}-radar-grid`} width="20" height="20" patternUnits="userSpaceOnUse">
            <path
              d="M 20 0 L 0 0 0 20"
              fill="none"
              stroke="rgba(99, 102, 241, 0.08)"
              strokeWidth="1"
            />
          </pattern>
          <radialGradient id={`${svgId}-radar-glow`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#6366f1" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#6366f1" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`${svgId}-locus-path-grad`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#6366f1" />
            <stop offset="50%" stopColor="#ec4899" />
            <stop offset="100%" stopColor="#06b6d4" />
          </linearGradient>
        </defs>

        <rect width="100%" height="100%" fill="#070c18" />
        <rect width="100%" height="100%" fill={`url(#${svgId}-radar-grid)`} />
        <rect width="100%" height="100%" fill={`url(#${svgId}-radar-glow)`} />

        {/* Architectural Rooms Floorplan */}
        <g opacity="0.6">
          <rect
            x="40"
            y="35"
            width="130"
            height="150"
            rx="8"
            fill="rgba(30, 41, 59, 0.4)"
            stroke="#334155"
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />
          <text x="50" y="55" fill="#64748b" fontSize="9" fontFamily="monospace" fontWeight="bold">
            ZONE A: ENTRY
          </text>

          <path d="M 170 100 L 220 100" stroke="#475569" strokeWidth="3" strokeDasharray="3 3" />

          <rect
            x="220"
            y="45"
            width="130"
            height="140"
            rx="8"
            fill="rgba(30, 41, 59, 0.4)"
            stroke="#334155"
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />
          <text x="230" y="65" fill="#64748b" fontSize="9" fontFamily="monospace" fontWeight="bold">
            ZONE B: SCALE
          </text>

          <path d="M 350 110 L 380 95" stroke="#475569" strokeWidth="3" strokeDasharray="3 3" />

          <rect
            x="380"
            y="30"
            width="90"
            height="160"
            rx="8"
            fill="rgba(30, 41, 59, 0.4)"
            stroke="#334155"
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />
          <text x="390" y="50" fill="#64748b" fontSize="9" fontFamily="monospace" fontWeight="bold">
            ZONE C: EXIT
          </text>
        </g>

        <path
          d="M 110 96 C 160 85, 200 132, 250 132 C 310 132, 340 100, 390 100"
          fill="none"
          stroke={`url(#${svgId}-locus-path-grad)`}
          strokeWidth="2.5"
          strokeDasharray="6 4"
        />

        <g>
          <circle
            cx={cx}
            cy={cy}
            r="25"
            fill="none"
            stroke="#6366f1"
            strokeWidth="1"
            strokeDasharray="3 3"
            opacity="0.6"
          />
          <circle
            cx={cx}
            cy={cy}
            r="50"
            fill="none"
            stroke="#6366f1"
            strokeWidth="1"
            strokeDasharray="4 4"
            opacity="0.3"
          />
          <circle
            cx={cx}
            cy={cy}
            r="75"
            fill="none"
            stroke="#6366f1"
            strokeWidth="0.75"
            strokeDasharray="4 4"
            opacity="0.15"
          />
          <circle
            cx={cx}
            cy={cy}
            r="18"
            fill="rgba(99, 102, 241, 0.2)"
            stroke="#818cf8"
            strokeWidth="2"
            className="animate-ping"
          />
        </g>

        <g transform="translate(460, 30)" opacity="0.65">
          <circle cx="0" cy="0" r="14" fill="#0b1120" stroke="#334155" strokeWidth="1" />
          <line x1="0" y1="-12" x2="0" y2="12" stroke="#64748b" strokeWidth="1" />
          <line x1="-12" y1="0" x2="12" y2="0" stroke="#64748b" strokeWidth="1" />
          <polygon points="0,-10 3,-3 -3,-3" fill="#ec4899" />
          <text x="0" y="-14" fill="#ec4899" fontSize="7" textAnchor="middle" fontWeight="bold">
            N
          </text>
        </g>
      </svg>
    </div>
  );
}
