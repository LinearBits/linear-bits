function Axes({ origin = 130 }: { origin?: number }) {
  return (
    <g stroke="currentColor" strokeWidth="1.4" fill="none">
      <path d={`M50 12V145 M38 ${origin}H316`} />
      <path d={`M46 17L50 11L54 17 M310 ${origin - 4} l6 4 -6 4`} />
      <text x="329" y={origin} stroke="none" fontSize="14">
        x
      </text>
      <text x="64" y="12" stroke="none" fontSize="14">
        y
      </text>
    </g>
  );
}

function Point({ x, y, open = false }: { x: number; y: number; open?: boolean }) {
  return (
    <circle
      cx={x}
      cy={y}
      r="5"
      fill={open ? 'var(--panel, white)' : 'currentColor'}
      stroke="currentColor"
      strokeWidth="2.5"
    />
  );
}

function Hole() {
  return (
    <>
      <Axes />
      <path d="M50 88L265 18" className="mint" stroke="currentColor" strokeWidth="3" />
      <path d="M50 46H179V130" fill="none" stroke="currentColor" strokeDasharray="4 4" />
      <g className="mint">
        <Point x={179} y={46} open />
      </g>
      <text x="36" y="46">
        6
      </text>
      <text x="179" y="143">
        3
      </text>
      <text x="257" y="67" className="value">
        y = x + 3
      </text>
      <text x="122" y="22" fontSize="14">
        Missing point
      </text>
    </>
  );
}

function Ramp() {
  return (
    <>
      <Axes />
      <path d="M50 118L170 46" className="mint" stroke="currentColor" strokeWidth="3" />
      <path
        d="M170 46Q191 29.2 212 6.52"
        className="blue"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
      />
      <path d="M50 46H170V130 M50 22H170" stroke="currentColor" strokeDasharray="4 4" fill="none" />
      <g className="mint">
        <Point x={170} y={46} open />
      </g>
      <g className="gold">
        <Point x={170} y={22} />
      </g>
      <text x="36" y="22">
        9
      </text>
      <text x="36" y="46">
        7
      </text>
      <text x="170" y="143">
        2
      </text>
      <text x="113" y="110" className="value">
        3x + 1
      </text>
      <text x="258" y="45" className="value">
        x² + 3
      </text>
      <text x="245" y="91" fontSize="14">
        f(2) = 9
      </text>
    </>
  );
}

function Squeeze() {
  return (
    <>
      <path
        d="M44 16 Q180 124 316 16 L316 124 Q180 16 44 124Z"
        fill="currentColor"
        className="mint"
        opacity=".12"
      />
      <path
        d="M44 16 Q180 124 316 16"
        className="blue"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
      />
      <path
        d="M44 124 Q180 16 316 124"
        className="gold"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
      />
      <g className="mint">
        <Point x={180} y={70} />
      </g>
      <text x="180" y="30" className="value">
        3 + (x − 2)²
      </text>
      <text x="180" y="113" className="value">
        3 − (x − 2)²
      </text>
      <text x="180" y="87" fontSize="14">
        (2, 3)
      </text>
    </>
  );
}

function Tangent() {
  return (
    <>
      <Axes origin={103} />
      <path
        d="M50 95 Q158 131 266 23"
        className="blue"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
      />
      <path d="M86 139L302 19" className="mint" stroke="currentColor" strokeWidth="3" />
      <path d="M50 79H194V103" stroke="currentColor" fill="none" strokeDasharray="4 4" />
      <g className="mint">
        <Point x={194} y={79} />
      </g>
      <text x="34" y="79">
        3
      </text>
      <text x="194" y="118">
        2
      </text>
      <text x="133" y="45" className="value">
        2x² − 3x + 1
      </text>
      <text x="279" y="66" fontSize="14">
        Tangent
      </text>
    </>
  );
}

function Garden() {
  return (
    <>
      <g className="mint">
        <rect x="48" y="20" width="132" height="110" rx="4" className="tile" />
        <path
          d="M70 20V130 M92 20V130 M114 20V130 M136 20V130 M158 20V130 M48 42H180 M48 64H180 M48 86H180 M48 108H180"
          stroke="currentColor"
          strokeWidth="1"
          opacity=".35"
        />
      </g>
      <text x="114" y="9" fontSize="14">
        6
      </text>
      <text x="34" y="75" fontSize="14">
        5
      </text>
      <text x="263" y="42" className="value">
        2(5 + 6) = 22
      </text>
      <text x="263" y="79" fontSize="14">
        Max area
      </text>
      <text x="263" y="106" className="value" fontSize="20">
        5 × 6 = 30
      </text>
    </>
  );
}

function Ladder() {
  return (
    <>
      <path d="M63 12V131H225" fill="none" stroke="currentColor" strokeWidth="3" />
      <path
        d="M63 19L147 131"
        stroke="currentColor"
        className="mint"
        strokeWidth="6"
        strokeLinecap="round"
      />
      <path d="M63 117H77V131" fill="none" stroke="currentColor" />
      <path
        d="M37 22V65l-5 -6m5 6 5 -6 M155 117H210l-6 -5m6 5 -6 5"
        className="blue"
        stroke="currentColor"
        fill="none"
        strokeWidth="2.5"
      />
      <text x="49" y="91">
        8
      </text>
      <text x="105" y="144">
        6
      </text>
      <text x="126" y="65" className="value">
        10
      </text>
      <text x="255" y="39" className="value">
        x² + y² = 100
      </text>
      <text x="255" y="77" className="value">
        dx/dt = 2
      </text>
      <text x="268" y="117" fontSize="14">
        Base moves out
      </text>
    </>
  );
}

function Rectangles() {
  return (
    <>
      <Axes />
      {[1, 2, 3].map((x) => (
        <g key={x} className="mint">
          <rect
            x={50 + (x - 1) * 80}
            y={130 - 12 * x * x}
            width="80"
            height={12 * x * x}
            className="tile"
          />
          <text x={50 + x * 80 - 40} y={118 - 12 * x * x} className="value">
            {x * x}
          </text>
          <Point x={50 + x * 80} y={130 - 12 * x * x} />
          <text x={50 + x * 80} y="143" fontSize="14">
            {x}
          </text>
        </g>
      ))}
      <path
        d="M50 130Q170 130 290 22"
        className="blue"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
      />
      <text x="117" y="39" className="value">
        y = x²
      </text>
      <text x="37" y="143" fontSize="14">
        0
      </text>
    </>
  );
}

function Tail() {
  const curve = Array.from({ length: 61 }, (_, i) => {
    const x = 2 + i / 10;
    const height = 144 * (6 / x ** 3);
    return `${50 + 32 * x},${130 - height}`;
  }).join(' ');
  return (
    <>
      <Axes />
      <polygon
        points={`114,130 ${curve} 306,130`}
        className="mint"
        fill="currentColor"
        opacity=".22"
      />
      <polyline points={curve} className="mint" strokeWidth="3" stroke="currentColor" fill="none" />
      <path d="M114 22V130" stroke="currentColor" strokeDasharray="4 4" />
      {[2, 4, 6, 8].map((x) => (
        <text key={x} x={50 + 32 * x} y="143" fontSize="14">
          {x}
        </text>
      ))}
      <text x="215" y="42" className="value">
        y = 6/x³
      </text>
      <text x="216" y="69" fontSize="14">
        F(x) = −3/x²
      </text>
      <text x="242" y="100" fontSize="14">
        x → ∞
      </text>
    </>
  );
}

function Geometric() {
  return (
    <>
      <path d="M28 122H332" stroke="currentColor" strokeWidth="1.5" />
      {['1', '2/5', '4/25', '8/125'].map((term, index) => {
        const height = 96 * (2 / 5) ** index;
        const x = 35 + 76 * index;
        return (
          <g key={term} className="mint">
            <rect x={x} y={122 - height} width="52" height={height} rx="3" className="tile" />
            <text x={x + 26} y={110 - height} className="value">
              {term}
            </text>
          </g>
        );
      })}
      <text x="235" y="32" fontSize="15">
        Ratio 2/5
      </text>
      <text x="180" y="140" fontSize="14">
        Successive terms
      </text>
    </>
  );
}

function Odometer() {
  return (
    <>
      <path d="M40 80H323M50 12V141" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M50 26Q82 62 114 80H50Z M242 80Q274 62 306 26V80Z"
        className="mint"
        fill="currentColor"
        opacity=".24"
      />
      <path d="M114 80Q178 116 242 80Z" className="gold" fill="currentColor" opacity=".32" />
      <path
        d="M50 26Q178 170 306 26"
        className="blue"
        stroke="currentColor"
        fill="none"
        strokeWidth="3"
      />
      <text x="30" y="14" fontSize="14">
        v
      </text>
      <text x="334" y="80" fontSize="14">
        t
      </text>
      <text x="50" y="95" fontSize="14">
        0
      </text>
      <text x="114" y="65" fontSize="14">
        1
      </text>
      <text x="242" y="65" fontSize="14">
        3
      </text>
      <text x="306" y="95" fontSize="14">
        4
      </text>
      <text x="71" y="65" className="value">
        +4
      </text>
      <text x="178" y="117" className="value">
        −4
      </text>
      <text x="285" y="65" className="value">
        +4
      </text>
    </>
  );
}

function Overlap() {
  return (
    <>
      <circle
        cx="133"
        cy="78"
        r="68"
        className="mint"
        stroke="currentColor"
        strokeWidth="2"
        fill="currentColor"
        fillOpacity=".12"
      />
      <circle
        cx="227"
        cy="78"
        r="68"
        className="blue"
        stroke="currentColor"
        strokeWidth="2"
        fill="currentColor"
        fillOpacity=".12"
      />
      <text x="114" y="42" fontSize="14">
        Even
      </text>
      <text x="247" y="42" fontSize="14">
        By 3
      </text>
      <text x="110" y="79" className="value" fontSize="21">
        10
      </text>
      <text x="180" y="79" className="value" fontSize="21">
        5
      </text>
      <text x="250" y="79" className="value" fontSize="21">
        5
      </text>
      <text x="180" y="110" fontSize="13">
        Both
      </text>
    </>
  );
}

function Detour() {
  return (
    <>
      <path
        d="M55 20H163 M55 56H163 M55 92H163 M55 128H163 M55 20V128 M91 20V128 M127 20V128 M163 20V128"
        stroke="currentColor"
        strokeWidth="1.5"
        opacity=".6"
      />
      <path d="M55 128V20H163" className="mint" stroke="currentColor" strokeWidth="4" fill="none" />
      <g className="mint">
        <Point x={55} y={128} />
        <Point x={163} y={20} />
      </g>
      <g className="gold">
        <circle cx="91" cy="92" r="11" className="tile" />
        <path d="M86 87l10 10 M86 97l10 -10" stroke="currentColor" strokeWidth="2" />
      </g>
      <text x="39" y="142" fontSize="13">
        Start
      </text>
      <text x="196" y="20" fontSize="14">
        Goal
      </text>
      <text x="260" y="61" className="value">
        All 20
      </text>
      <text x="260" y="91" className="value">
        Blocked 12
      </text>
      <text x="260" y="121" className="value">
        Avoid 8
      </text>
    </>
  );
}

function Dice() {
  return (
    <>
      <text x="180" y="23" fontSize="14">
        First die
      </text>
      <text x="180" y="137" fontSize="14">
        Second die
      </text>
      {Array.from({ length: 6 }, (_, i) => (
        <g key={i} transform={`translate(${65 + i * 46} 0)`} className="mint">
          <rect x="-19" y="37" width="38" height="34" rx="7" className="tile" />
          <rect x="-19" y="86" width="38" height="34" rx="7" className="tile" />
          <text y="54" className="value">
            {i + 1}
          </text>
          <text y="103" className="value">
            {6 - i}
          </text>
          <path d="M0 71V86" stroke="currentColor" strokeWidth="2" />
        </g>
      ))}
    </>
  );
}

export const mathDiagrams = {
  hole: Hole,
  ramp: Ramp,
  squeeze: Squeeze,
  tangent: Tangent,
  garden: Garden,
  ladder: Ladder,
  rectangles: Rectangles,
  tail: Tail,
  geometric: Geometric,
  odometer: Odometer,
  overlap: Overlap,
  detour: Detour,
  dice: Dice,
};
