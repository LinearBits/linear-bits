import type { ReactNode } from 'react';
import type { ArrayMemoryProblemId } from '@/content/memorizeArrayData';
import type { MemorySceneVisualSpec } from './memorySceneVisuals';
import {
  ACCENT,
  Arrow,
  BAD,
  Chip,
  GOOD,
  Label,
  Marker,
  MUTED,
  PANEL,
  SOFT,
  Star,
} from './sceneSvgMarks';

export function renderMemorySceneSortCase(
  problemId: ArrayMemoryProblemId,
  arrowId: string,
  spec: MemorySceneVisualSpec,
): ReactNode {
  const [first, second, third] = spec.markers;
  switch (problemId) {
    case 'prep-arrays-find-duplicate-and-missing':
      return (
        <>
          <Marker name={first}>
            <Label x={69} y={47} accent>
              EXPECTED
            </Label>
            {[1, 2, 3, 4].map((value, index) => (
              <Chip key={value} x={20 + index * 34} y={58} width={28} label={value} />
            ))}
            <Label x={69} y={116}>
              OBSERVED
            </Label>
            {[1, 2, 2, 4].map((value, index) => (
              <Chip
                key={index}
                x={20 + index * 34}
                y={125}
                width={28}
                label={value}
                active={index === 2}
              />
            ))}
          </Marker>
          <Marker name={second}>
            <path
              d="M166 62 l24 30 l-24 30 l-24 -30 Z"
              fill={SOFT}
              stroke={ACCENT}
              strokeWidth="2.5"
            />
            <Label x={166} y={89} accent>
              XOR
            </Label>
            <path
              d="M166 122 V150 M160 145 L166 152 L172 145"
              fill="none"
              stroke={ACCENT}
              strokeWidth="2"
            />
          </Marker>
          <Marker name={third}>
            <rect
              x="210"
              y="47"
              width="81"
              height="45"
              rx="12"
              fill={SOFT}
              stroke={BAD}
              strokeWidth="2"
            />
            <Label x={250} y={65}>
              DUPLICATE
            </Label>
            <Label x={250} y={83} accent size={16}>
              2
            </Label>
            <rect
              x="210"
              y="111"
              width="81"
              height="45"
              rx="12"
              fill={PANEL}
              stroke={ACCENT}
              strokeWidth="2"
            />
            <Label x={250} y={129}>
              MISSING
            </Label>
            <Label x={250} y={148} accent size={16}>
              3
            </Label>
          </Marker>
        </>
      );
    case 'prep-arrays-find-duplicate-number':
      return (
        <>
          <Marker name={first}>
            {(
              [
                [66, 88, 1],
                [123, 55, 3],
                [193, 54, 4],
                [242, 99, 2],
                [185, 137, 5],
                [113, 132, 3],
              ] as const
            ).map(([x, y, value], index) => (
              <g key={index}>
                <circle
                  cx={x}
                  cy={y}
                  r="18"
                  fill={index === 1 || index === 5 ? SOFT : PANEL}
                  stroke={index === 1 || index === 5 ? ACCENT : MUTED}
                  strokeWidth="2"
                />
                <Label x={x} y={y + 4} accent={index === 1 || index === 5}>
                  {value}
                </Label>
              </g>
            ))}
            <path
              d="M84 78 L105 63 M141 54 H175 M210 64 L230 84 M234 116 L202 130 M167 136 L131 133 M107 119 L76 102"
              fill="none"
              stroke={MUTED}
              strokeWidth="2"
            />
          </Marker>
          <Marker name={second}>
            <path d="M70 68 Q109 22 145 54" fill="none" stroke={GOOD} strokeWidth="3" />
            <circle cx="90" cy="49" r="7" fill={GOOD} />
            <Label x={76} y={31} accent>
              TORTOISE
            </Label>
          </Marker>
          <Marker name={third}>
            <path
              d="M120 42 Q212 8 250 83"
              fill="none"
              stroke={ACCENT}
              strokeDasharray="6 4"
              strokeWidth="3"
            />
            <circle cx="205" cy="29" r="7" fill={ACCENT} />
            <Label x={242} y={26} accent>
              HARE
            </Label>
            <circle
              cx="123"
              cy="55"
              r="25"
              fill="none"
              stroke={BAD}
              strokeWidth="2"
              strokeDasharray="3 4"
            />
            <Label x={123} y={161} accent>
              MEET · RESET · MEET
            </Label>
          </Marker>
        </>
      );
    case 'bubble-sort':
      return (
        <>
          <Marker name={first}>
            {[16, 10, 22, 13, 28].map((radius, index) => (
              <Star key={index} cx={57 + index * 50} cy={105} r={radius / 2} active={index === 4} />
            ))}
            <Label x={160} y={149}>
              adjacent star line
            </Label>
          </Marker>
          <Marker name={second}>
            <path
              d="M97 79 Q122 52 147 79 M147 79 Q172 52 197 79"
              fill="none"
              stroke={ACCENT}
              strokeWidth="2.5"
            />
            <Arrow x1={100} y1={77} x2={142} y2={77} markerId={arrowId} curve={12} />
            <Label x={147} y={42} accent>
              SWAP NEIGHBORS
            </Label>
          </Marker>
          <Marker name={third}>
            <rect
              x="244"
              y="72"
              width="43"
              height="67"
              rx="9"
              fill={SOFT}
              stroke={ACCENT}
              strokeWidth="2"
              strokeDasharray="5 3"
            />
            <Label x={265} y={55} accent>
              FINAL
            </Label>
            <Label x={265} y={160}>
              sorted suffix
            </Label>
          </Marker>
        </>
      );
    case 'selection-sort':
      return (
        <>
          <Marker name={first}>
            <path d="M38 46 L94 71 L86 92 L28 67 Z" fill={PANEL} stroke={ACCENT} strokeWidth="2" />
            <circle cx="34" cy="57" r="16" fill={SOFT} stroke={ACCENT} strokeWidth="2" />
            <path
              d="M91 79 Q174 20 270 68"
              fill="none"
              stroke={ACCENT}
              strokeDasharray="4 4"
              strokeWidth="2"
            />
            <Label x={62} y={115} accent>
              SCAN ALL
            </Label>
          </Marker>
          <Marker name={second}>
            {[14, 8, 18, 11].map((radius, index) => (
              <Star
                key={index}
                cx={130 + index * 44}
                cy={82 + (index % 2) * 14}
                r={radius / 2}
                active={index === 1}
              />
            ))}
            <circle cx="174" cy="96" r="17" fill="none" stroke={GOOD} strokeWidth="2" />
            <Label x={174} y={125} accent>
              MIN
            </Label>
          </Marker>
          <Marker name={third}>
            <rect
              x="112"
              y="138"
              width="39"
              height="22"
              rx="5"
              fill={SOFT}
              stroke={ACCENT}
              strokeWidth="2"
            />
            <Arrow x1={174} y1={116} x2={144} y2={137} markerId={arrowId} />
            <Label x={202} y={154}>
              seal next prefix slot
            </Label>
          </Marker>
        </>
      );
    case 'insertion-sort':
      return (
        <>
          <Marker name={first}>
            {[2, 5, 8, 11].map((value, index) => (
              <g key={value} transform={`rotate(${index * 2 - 3} ${75 + index * 46} 112)`}>
                <Chip x={58 + index * 46} y={95} width={36} label={value} />
              </g>
            ))}
            <Label x={128} y={146}>
              sorted card hand
            </Label>
          </Marker>
          <Marker name={second}>
            <Chip x={198} y={47} width={40} label={7} active />
            <Label x={218} y={35} accent>
              LIFT KEY
            </Label>
            <Arrow x1={218} y1={81} x2={170} y2={95} markerId={arrowId} />
          </Marker>
          <Marker name={third}>
            <rect
              x="150"
              y="92"
              width="40"
              height="42"
              rx="8"
              fill="none"
              stroke={GOOD}
              strokeWidth="2.5"
              strokeDasharray="5 4"
            />
            <Arrow x1={206} y1={145} x2={188} y2={127} markerId={arrowId} />
            <Label x={229} y={158} accent>
              SHIFT → GAP
            </Label>
          </Marker>
        </>
      );
    case 'merge-sort':
      return (
        <>
          <Marker name={first}>
            <rect
              x="112"
              y="22"
              width="96"
              height="24"
              rx="7"
              fill={PANEL}
              stroke={ACCENT}
              strokeWidth="2"
            />
            <Label x={160} y={38} accent>
              8 · 3 · 6 · 1
            </Label>
            <path d="M144 47 L100 66 M176 47 L220 66" stroke={MUTED} strokeWidth="2" />
            <rect x="63" y="65" width="75" height="23" rx="6" fill={PANEL} stroke={MUTED} />
            <rect x="182" y="65" width="75" height="23" rx="6" fill={PANEL} stroke={MUTED} />
            <Label x={100} y={80}>
              8 · 3
            </Label>
            <Label x={220} y={80}>
              6 · 1
            </Label>
          </Marker>
          <Marker name={second}>
            {[70, 115, 205, 250].map((x) => (
              <Star key={x} cx={x} cy={106} r={9} active />
            ))}
            <path
              d="M100 89 L70 97 M100 89 L115 97 M220 89 L205 97 M220 89 L250 97"
              stroke={MUTED}
            />
            <Label x={160} y={122} accent>
              SPLIT TO SINGLES
            </Label>
          </Marker>
          <Marker name={third}>
            <path d="M65 138 H255" stroke={ACCENT} strokeWidth="4" />
            {[1, 3, 6, 8].map((value, index) => (
              <circle
                key={value}
                cx={98 + index * 42}
                cy="138"
                r="10"
                fill={PANEL}
                stroke={ACCENT}
                strokeWidth="2"
              />
            ))}
            <Label x={160} y={160} accent>
              ZIP SORTED FRONTS
            </Label>
          </Marker>
        </>
      );
    case 'quick-sort':
      return (
        <>
          <Marker name={first}>
            <path
              d="M143 55 L177 55 L193 109 L160 132 L127 109 Z"
              fill={SOFT}
              stroke={ACCENT}
              strokeWidth="2.5"
            />
            <Label x={160} y={91}>
              PIVOT
            </Label>
            <Label x={160} y={108} accent size={15}>
              6
            </Label>
          </Marker>
          <Marker name={second}>
            {[2, 4, 1].map((value, index) => (
              <g key={value}>
                <Star cx={49 + index * 36} cy={116 - index * 18} r={7 + value / 2} />
                <Label x={49 + index * 36} y={120 - index * 18}>
                  {value}
                </Label>
              </g>
            ))}
            <Arrow x1={127} y1={102} x2={103} y2={102} markerId={arrowId} />
            <Label x={72} y={154} accent>
              SMALLER
            </Label>
          </Marker>
          <Marker name={third}>
            {[9, 8, 11].map((value, index) => (
              <g key={value}>
                <Star cx={219 + index * 27} cy={88 + index * 17} r={8 + value / 3} />
                <Label x={219 + index * 27} y={92 + index * 17}>
                  {value}
                </Label>
              </g>
            ))}
            <Arrow x1={193} y1={102} x2={216} y2={102} markerId={arrowId} />
            <Label x={250} y={154} accent>
              LARGER
            </Label>
          </Marker>
        </>
      );
    case 'heap-sort':
      return (
        <>
          <Marker name={first}>
            {(
              [
                [144, 44, 9],
                [103, 83, 7],
                [185, 83, 8],
                [75, 124, 3],
                [123, 124, 5],
                [171, 124, 4],
                [219, 124, 2],
              ] as const
            ).map(([x, y, value], index) => (
              <g key={value}>
                {index > 0 ? (
                  <line
                    x1={index < 3 ? 144 : index < 5 ? 103 : 185}
                    y1={index < 3 ? 44 : 83}
                    x2={x}
                    y2={y}
                    stroke={MUTED}
                    strokeWidth="1.5"
                  />
                ) : null}
                <Star cx={x} cy={y} r={index === 0 ? 16 : 12} active={index === 0} />
                <Label x={x} y={y + 4} accent={index === 0}>
                  {value}
                </Label>
              </g>
            ))}
          </Marker>
          <Marker name={second}>
            <Arrow x1={159} y1={38} x2={263} y2={52} markerId={arrowId} curve={20} />
            <Label x={214} y={26} accent>
              EXTRACT MAX
            </Label>
          </Marker>
          <Marker name={third}>
            {[9, 8, 7].map((value, index) => (
              <Chip
                key={value}
                x={246}
                y={52 + index * 32}
                width={34}
                label={value}
                active={index === 0}
              />
            ))}
            <path d="M237 48 V150" stroke={ACCENT} strokeWidth="2" strokeDasharray="4 4" />
            <Label x={263} y={160} accent>
              SORTED
            </Label>
          </Marker>
        </>
      );
    default:
      return null;
  }
}
