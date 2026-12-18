import type { ReactNode } from 'react';
import type { ArrayMemoryProblemId } from '@/content/memorizeArrayData';
import type { MemorySceneVisualSpec } from './memorySceneVisuals';
import {
  ACCENT,
  Arrow,
  BAD,
  Bar,
  Chip,
  GOOD,
  Label,
  Marker,
  MUTED,
  PANEL,
  SOFT,
} from './sceneSvgMarks';

export function renderMemorySceneGreedyStackCase(
  problemId: ArrayMemoryProblemId,
  arrowId: string,
  spec: MemorySceneVisualSpec,
): ReactNode {
  const [first, second, third] = spec.markers;
  switch (problemId) {
    case 'prep-arrays-max-profit-selling-stocks':
      return (
        <>
          <Marker name={first}>
            <path
              d="M42 129 L79 96 L114 115 L153 59 L193 82 L266 37"
              fill="none"
              stroke={ACCENT}
              strokeWidth="3"
            />
            {[42, 79, 114, 153, 193, 266].map((x, index) => (
              <circle
                key={x}
                cx={x}
                cy={[129, 96, 115, 59, 82, 37][index]}
                r="4"
                fill={index === 0 ? GOOD : ACCENT}
              />
            ))}
            <Label x={160} y={151}>
              price ticker over time →
            </Label>
          </Marker>
          <Marker name={second}>
            <path d="M34 129 H268" stroke={MUTED} strokeWidth="1" strokeDasharray="3 5" />
            <rect
              x="31"
              y="104"
              width="54"
              height="27"
              rx="7"
              fill={SOFT}
              stroke={GOOD}
              strokeWidth="2"
            />
            <Label x={58} y={121} accent>
              CHEAPEST
            </Label>
          </Marker>
          <Marker name={third}>
            <Arrow x1={51} y1={91} x2={250} y2={36} markerId={arrowId} curve={15} />
            <Label x={157} y={58} accent>
              BEST SPREAD
            </Label>
          </Marker>
        </>
      );
    case 'prep-arrays-jump-game':
      return (
        <>
          <Marker name={first}>
            {[2, 3, 1, 1, 4].map((value, index) => (
              <Chip key={index} x={42 + index * 47} y={103} label={value} active={index < 4} />
            ))}
            <Label x={160} y={150}>
              numbered jump tiles
            </Label>
          </Marker>
          <Marker name={second}>
            <path
              d="M59 98 Q106 34 153 98 M106 98 Q176 18 247 98"
              fill="none"
              stroke={ACCENT}
              strokeWidth="2.4"
            />
            <circle cx="59" cy="98" r="5" fill={ACCENT} />
            <circle cx="106" cy="98" r="5" fill={ACCENT} />
          </Marker>
          <Marker name={third}>
            <path d="M42 137 H235" stroke={GOOD} strokeWidth="6" />
            <path d="M235 130 V144" stroke={GOOD} strokeWidth="3" />
            <Arrow x1={206} y1={61} x2={245} y2={98} markerId={arrowId} />
            <Label x={236} y={158} accent>
              FRONTIER
            </Label>
          </Marker>
        </>
      );
    case 'prep-arrays-find-majority-element':
      return (
        <>
          <Marker name={first}>
            {[0, 1, 2].map((index) => (
              <g key={index}>
                <circle
                  cx={65 + index * 67}
                  cy="79"
                  r="14"
                  fill={PANEL}
                  stroke={MUTED}
                  strokeWidth="1.5"
                />
                <circle
                  cx={93 + index * 67}
                  cy="79"
                  r="14"
                  fill={PANEL}
                  stroke={BAD}
                  strokeWidth="1.5"
                />
                <Label x={65 + index * 67} y={83}>
                  A
                </Label>
                <Label x={93 + index * 67} y={83}>
                  B
                </Label>
              </g>
            ))}
          </Marker>
          <Marker name={second}>
            {[79, 146, 213].map((x) => (
              <path
                key={x}
                d={`M${x - 15} 64 L${x + 15} 94 M${x + 15} 64 L${x - 15} 94`}
                stroke={BAD}
                strokeWidth="2"
              />
            ))}
            <Label x={146} y={116}>
              opposites cancel in pairs
            </Label>
          </Marker>
          <Marker name={third}>
            <circle cx="269" cy="82" r="27" fill={SOFT} stroke={ACCENT} strokeWidth="3" />
            <Label x={269} y={88} accent size={20}>
              A
            </Label>
            <path d="M250 121 H288" stroke={ACCENT} strokeWidth="3" />
            <Label x={269} y={140} accent>
              SURVIVES
            </Label>
          </Marker>
        </>
      );
    case 'prep-arrays-task-scheduler':
      return (
        <>
          <Marker name={first}>
            {[0, 1, 2].map((index) => (
              <Chip key={index} x={46 + index * 87} y={76} label="A" active />
            ))}
            <Label x={160} y={49} accent>
              busiest task anchors frame
            </Label>
          </Marker>
          <Marker name={second}>
            {[83, 126, 170, 213].map((x, index) => (
              <rect
                key={x}
                x={x}
                y="81"
                width="34"
                height="20"
                rx="5"
                fill={index % 2 ? SOFT : PANEL}
                stroke={MUTED}
              />
            ))}
            <Label x={160} y={120}>
              cooldown gaps fill with B · C · idle
            </Label>
          </Marker>
          <Marker name={third}>
            <circle cx="160" cy="144" r="18" fill={PANEL} stroke={ACCENT} strokeWidth="2" />
            <path d="M160 144 L160 133 M160 144 L170 150" stroke={ACCENT} strokeWidth="2.5" />
            <Label x={193} y={148} accent>
              n = 2
            </Label>
          </Marker>
        </>
      );
    case 'prep-arrays-self-exclude-product':
      return (
        <>
          <Marker name={first}>
            <circle cx="39" cy="48" r="13" fill={SOFT} stroke={ACCENT} strokeWidth="2.2" />
            <path d="M30 39 Q26 27 37 33 M48 39 Q53 27 42 33" stroke={ACCENT} strokeWidth="2.3" />
            <path d="M31 53 H47 M35 59 L31 66 M43 59 L48 66" stroke={MUTED} strokeWidth="1.7" />
            <Label x={39} y={75} accent size={8}>
              EAST GOAT
            </Label>
            <path d="M57 84 H136" stroke={ACCENT} strokeWidth="5" />
            <Arrow x1={95} y1={84} x2={133} y2={84} markerId={arrowId} />
            <Label x={96} y={64} accent size={8}>
              STAMP BEFORE
            </Label>
            <Chip x={53} y={111} width={26} label={2} />
            <Chip x={84} y={111} width={26} label={3} />
            <Label x={81} y={152} size={8}>
              prefix: 2 × 3 = 6
            </Label>
          </Marker>
          <Marker name={second}>
            <rect
              x="137"
              y="66"
              width="47"
              height="44"
              rx="8"
              fill={SOFT}
              stroke={ACCENT}
              strokeWidth="2.5"
            />
            <path d="M143 75 H178" stroke={MUTED} strokeWidth="1.5" />
            <Label x={160} y={89}>
              MOLD i
            </Label>
            <Label x={160} y={100} accent size={8}>
              OUT = 6 × 20
            </Label>
            <Chip x={147} y={114} width={26} label={7} active />
            <Arrow x1={160} y1={150} x2={160} y2={143} markerId={arrowId} dashed />
            <Label x={160} y={160} accent size={8}>
              then feed 7
            </Label>
          </Marker>
          <Marker name={third}>
            <circle cx="281" cy="48" r="13" fill={SOFT} stroke={GOOD} strokeWidth="2.2" />
            <path
              d="M272 39 Q267 27 278 33 M290 39 Q295 27 284 33"
              stroke={GOOD}
              strokeWidth="2.3"
            />
            <path
              d="M273 53 H289 M277 59 L272 66 M285 59 L290 66"
              stroke={MUTED}
              strokeWidth="1.7"
            />
            <Label x={281} y={75} accent size={8}>
              WEST GOAT
            </Label>
            <path d="M263 84 H185" stroke={GOOD} strokeWidth="5" />
            <Arrow x1={225} y1={84} x2={187} y2={84} markerId={arrowId} />
            <Label x={224} y={64} accent size={8}>
              PRESS BEFORE
            </Label>
            <Chip x={210} y={111} width={26} label={5} />
            <Chip x={241} y={111} width={26} label={4} />
            <Chip x={283} y={111} width={22} label={0} crossed />
            <circle cx="292" cy="146" r="9" fill={PANEL} stroke={BAD} strokeWidth="1.8" />
            <path d="M287 146 H297 M292 141 V141 M292 151 V151" stroke={BAD} strokeWidth="1.8" />
            <Label x={243} y={152} size={8}>
              suffix: 5 × 4 = 20
            </Label>
            <Label x={281} y={160} accent size={8}>
              0 jams divide
            </Label>
          </Marker>
        </>
      );
    case 'prep-arrays-max-product-of-subarray':
      return (
        <>
          <Marker name={first}>
            <path
              d="M72 142 C45 111 77 96 65 66 C100 83 110 113 92 142 Z"
              fill={SOFT}
              stroke={MUTED}
              strokeWidth="2"
            />
            <Label x={81} y={157}>
              MIN −12
            </Label>
          </Marker>
          <Marker name={second}>
            <path
              d="M144 49 l17 28 l-14 7 l25 31 l-8 -25 l17 -8 l-25 -33 Z"
              fill={SOFT}
              stroke={BAD}
              strokeWidth="2.5"
            />
            <Label x={160} y={37} accent>
              × NEGATIVE
            </Label>
            <path
              d="M106 103 Q160 61 214 103"
              fill="none"
              stroke={ACCENT}
              strokeDasharray="4 4"
              strokeWidth="2"
            />
            <Arrow x1={105} y1={105} x2={207} y2={105} markerId={arrowId} curve={30} />
          </Marker>
          <Marker name={third}>
            <path
              d="M236 142 C201 101 239 85 225 47 C271 78 279 112 252 142 Z"
              fill={SOFT}
              stroke={ACCENT}
              strokeWidth="3"
            />
            <Label x={241} y={157} accent>
              MAX 24
            </Label>
          </Marker>
        </>
      );
    case 'prep-arrays-trap-most-water':
      return (
        <>
          <Marker name={first}>
            <rect
              x="51"
              y="47"
              width="18"
              height="101"
              rx="3"
              fill={PANEL}
              stroke={ACCENT}
              strokeWidth="2.5"
            />
            <Label x={60} y={160}>
              L
            </Label>
          </Marker>
          <Marker name={second}>
            <rect x="69" y="78" width="184" height="70" fill={SOFT} stroke="none" />
            <path d="M69 78 H253" stroke={ACCENT} strokeWidth="2" strokeDasharray="5 4" />
            <Label x={160} y={111} accent>
              AREA = width × short wall
            </Label>
          </Marker>
          <Marker name={third}>
            <rect
              x="253"
              y="77"
              width="18"
              height="71"
              rx="3"
              fill={PANEL}
              stroke={ACCENT}
              strokeWidth="2.5"
            />
            <Arrow x1={260} y1={63} x2={225} y2={63} markerId={arrowId} />
            <Label x={260} y={45} accent>
              SHORT MOVES
            </Label>
          </Marker>
        </>
      );
    case 'prep-arrays-trap-rain-water':
      return (
        <>
          <Marker name={first}>
            <Bar x={35} height={95} active />
            <path d="M31 47 L45 35 L58 47" fill="none" stroke={ACCENT} strokeWidth="2" />
            <Label x={48} y={26} accent>
              leftMax
            </Label>
          </Marker>
          <Marker name={second}>
            {[45, 18, 42, 27, 66, 20].map((height, index) => (
              <Bar key={index} x={67 + index * 31} height={height} width={23} />
            ))}
            <path d="M67 85 H251 V151 H67 Z" fill={SOFT} opacity="0.9" />
            <path d="M67 85 H251" stroke={ACCENT} strokeWidth="2" strokeDasharray="4 4" />
            <Label x={159} y={109} accent>
              settled basin water
            </Label>
          </Marker>
          <Marker name={third}>
            <Bar x={263} height={117} active />
            <path d="M259 27 L273 16 L286 27" fill="none" stroke={ACCENT} strokeWidth="2" />
            <Label x={274} y={161} accent>
              rightMax
            </Label>
          </Marker>
        </>
      );
    case 'prep-arrays-max-rectangle-in-histogram':
      return (
        <>
          <Marker name={first}>
            {[38, 72, 97, 65, 42].map((height, index) => (
              <Bar
                key={index}
                x={38 + index * 37}
                height={height}
                width={28}
                active={index === 2}
              />
            ))}
            <Label x={130} y={161}>
              histogram skyline
            </Label>
          </Marker>
          <Marker name={second}>
            <rect
              x="237"
              y="52"
              width="51"
              height="95"
              rx="9"
              fill={PANEL}
              stroke={ACCENT}
              strokeWidth="2"
            />
            {[2, 1, 0].map((value, index) => (
              <rect
                key={value}
                x="248"
                y={68 + index * 23}
                width="29"
                height="17"
                rx="4"
                fill={SOFT}
                stroke={MUTED}
              />
            ))}
            <Label x={262} y={43} accent>
              STACK
            </Label>
          </Marker>
          <Marker name={third}>
            <rect
              x="75"
              y="79"
              width="139"
              height="72"
              fill="none"
              stroke={GOOD}
              strokeWidth="3"
              strokeDasharray="5 4"
            />
            <Arrow x1={220} y1={97} x2={246} y2={97} markerId={arrowId} />
            <Label x={145} y={67} accent>
              shorter bar closes rectangle
            </Label>
          </Marker>
        </>
      );
    default:
      return null;
  }
}
