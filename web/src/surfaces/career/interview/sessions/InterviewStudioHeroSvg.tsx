export function InterviewStudioHeroSvg() {
  return (
    <svg
      viewBox="0 0 360 228"
      className="h-full w-full"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-hidden="true"
    >
      {/* Studio outer frame */}
      <rect
        x="8"
        y="8"
        width="344"
        height="212"
        rx="16"
        strokeWidth="1.25"
        style={{
          fill: 'var(--panel2)',
          stroke: 'var(--border)',
        }}
      />
      {/* Top window bar */}
      <rect x="8" y="8" width="344" height="28" rx="16" style={{ fill: 'var(--panel)' }} />
      <circle cx="24" cy="22" r="3.5" style={{ fill: 'var(--bad)' }} />
      <circle cx="35" cy="22" r="3.5" style={{ fill: 'var(--warn)' }} />
      <circle cx="46" cy="22" r="3.5" style={{ fill: 'var(--good)' }} />
      <rect
        x="118"
        y="16"
        width="112"
        height="12"
        rx="6"
        style={{ fill: 'var(--panel2)', stroke: 'var(--border)' }}
        strokeWidth="1"
      />
      <circle cx="127" cy="22" r="2.5" style={{ fill: 'var(--good)' }} />
      <rect x="134" y="20" width="62" height="4" rx="2" style={{ fill: 'var(--text-3)' }} />

      {/* Left pane: Live code editor */}
      <rect
        x="18"
        y="44"
        width="162"
        height="120"
        rx="10"
        strokeWidth="1"
        style={{ fill: 'var(--bg)', stroke: 'var(--border)' }}
      />
      {/* Code lines */}
      <rect x="28" y="56" width="44" height="5" rx="2.5" style={{ fill: 'var(--accent)' }} />
      <rect x="76" y="56" width="52" height="5" rx="2.5" style={{ fill: 'var(--text-2)' }} />
      <rect x="36" y="68" width="78" height="4.5" rx="2.25" style={{ fill: 'var(--text-3)' }} />
      <rect x="36" y="79" width="96" height="4.5" rx="2.25" style={{ fill: 'var(--text-2)' }} />
      <rect
        x="32"
        y="89"
        width="136"
        height="15"
        rx="4"
        style={{ fill: 'color-mix(in srgb, var(--accent) 16%, transparent)' }}
      />
      <rect x="36" y="94" width="88" height="4.5" rx="2.25" style={{ fill: 'var(--accent)' }} />
      <rect x="36" y="109" width="66" height="4.5" rx="2.25" style={{ fill: 'var(--text-3)' }} />
      <rect x="28" y="121" width="32" height="4.5" rx="2.25" style={{ fill: 'var(--text-3)' }} />

      {/* Runner verdict pill inside code pane */}
      <rect x="28" y="138" width="82" height="16" rx="8" style={{ fill: 'var(--goodbg)' }} />
      <circle cx="38" cy="146" r="3" style={{ fill: 'var(--good)' }} />
      <rect x="45" y="144" width="54" height="4" rx="2" style={{ fill: 'var(--good)' }} />

      {/* Right pane: System design canvas */}
      <rect
        x="188"
        y="44"
        width="154"
        height="120"
        rx="10"
        strokeWidth="1"
        style={{ fill: 'var(--bg)', stroke: 'var(--border)' }}
      />
      {/* Architecture nodes & connectors */}
      <rect
        x="200"
        y="58"
        width="54"
        height="26"
        rx="6"
        strokeWidth="1.25"
        style={{ fill: 'var(--panel2)', stroke: 'var(--border)' }}
      />
      <rect x="208" y="66" width="38" height="4" rx="2" style={{ fill: 'var(--text)' }} />
      <rect x="208" y="73" width="24" height="3" rx="1.5" style={{ fill: 'var(--text-3)' }} />

      <path
        d="M 254 71 L 274 71"
        fill="none"
        strokeWidth="1.5"
        strokeDasharray="2 2"
        style={{ stroke: 'var(--accent)' }}
      />

      <rect
        x="274"
        y="58"
        width="58"
        height="26"
        rx="6"
        strokeWidth="1.25"
        style={{ fill: 'var(--panel2)', stroke: 'var(--accent)' }}
      />
      <circle cx="284" cy="71" r="3.5" style={{ fill: 'var(--accent)' }} />
      <rect x="292" y="69" width="32" height="4" rx="2" style={{ fill: 'var(--text)' }} />

      <path
        d="M 227 84 L 227 106 L 244 106"
        fill="none"
        strokeWidth="1.5"
        style={{ stroke: 'var(--border)' }}
      />

      <rect
        x="244"
        y="96"
        width="88"
        height="24"
        rx="6"
        strokeWidth="1.25"
        style={{ fill: 'var(--panel)', stroke: 'var(--border)' }}
      />
      <circle cx="254" cy="108" r="3" style={{ fill: 'var(--good)' }} />
      <rect x="262" y="106" width="46" height="4" rx="2" style={{ fill: 'var(--text-2)' }} />

      {/* Hand-drawn freehand stroke */}
      <path
        d="M 206 138 Q 230 132 258 140 T 320 136"
        fill="none"
        strokeWidth="1.75"
        strokeLinecap="round"
        style={{ stroke: 'var(--accent)' }}
      />

      {/* Bottom debrief strip */}
      <rect x="18" y="172" width="324" height="38" rx="8" style={{ fill: 'var(--panel)' }} />
      <circle cx="36" cy="191" r="8" style={{ fill: 'var(--accentbg)' }} />
      <path
        d="M32 191 L35 194 L41 188"
        fill="none"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ stroke: 'var(--accent)' }}
      />
      <rect x="52" y="184" width="76" height="5" rx="2.5" style={{ fill: 'var(--text)' }} />
      <rect x="52" y="193" width="110" height="4" rx="2" style={{ fill: 'var(--text-3)' }} />

      {/* Mini rubric bars on right */}
      <g>
        <rect x="206" y="183" width="54" height="5" rx="2.5" style={{ fill: 'var(--panel2)' }} />
        <rect x="206" y="183" width="46" height="5" rx="2.5" style={{ fill: 'var(--good)' }} />
        <rect x="206" y="193" width="54" height="5" rx="2.5" style={{ fill: 'var(--panel2)' }} />
        <rect x="206" y="193" width="42" height="5" rx="2.5" style={{ fill: 'var(--accent)' }} />
      </g>
      <rect x="272" y="182" width="58" height="18" rx="9" style={{ fill: 'var(--goodbg)' }} />
      <rect x="283" y="189" width="36" height="4" rx="2" style={{ fill: 'var(--good)' }} />
    </svg>
  );
}
