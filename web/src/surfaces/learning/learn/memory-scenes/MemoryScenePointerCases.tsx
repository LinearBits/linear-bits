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
  Rail,
  SOFT,
} from './sceneSvgMarks';

export function renderMemoryScenePointerCase(
  problemId: ArrayMemoryProblemId,
  arrowId: string,
  spec: MemorySceneVisualSpec,
): ReactNode {
  const [first, second, third] = spec.markers;
  switch (problemId) {
    case 'two-sum-sorted':
      return (
        <>
          <Marker name={first}>
            <Rail y={87} values={[2, 4, 7, 11]} />
            <Label x={160} y={139}>
              ordered number rail
            </Label>
          </Marker>
          <Marker name={second}>
            <path d="M83 78 V60 H128" fill="none" stroke={ACCENT} strokeWidth="2.5" />
            <Arrow x1={84} y1={58} x2={117} y2={58} markerId={arrowId} />
            <Label x={83} y={50} accent>
              L ↑
            </Label>
          </Marker>
          <Marker name={third}>
            <path d="M249 78 V60 H204" fill="none" stroke={ACCENT} strokeWidth="2.5" />
            <Arrow x1={249} y1={58} x2={215} y2={58} markerId={arrowId} />
            <Label x={249} y={50} accent>
              R ↓
            </Label>
            <circle cx="160" cy="44" r="20" fill={SOFT} stroke={ACCENT} strokeWidth="2" />
            <Label x={160} y={41}>
              TARGET
            </Label>
            <Label x={160} y={55} accent size={13}>
              13
            </Label>
          </Marker>
        </>
      );
    case 'prep-arrays-find-intersection-of-two-sorted':
      return (
        <>
          <Marker name={first}>
            <Rail y={48} values={[1, 2, 4, 7]} />
            <path d="M72 43 l10 -9 l10 9" fill="none" stroke={ACCENT} strokeWidth="2" />
          </Marker>
          <Marker name={second}>
            <Rail y={103} values={[2, 4, 8]} />
            <path d="M72 147 l10 9 l10 -9" fill="none" stroke={ACCENT} strokeWidth="2" />
          </Marker>
          <Marker name={third}>
            <rect
              x="252"
              y="51"
              width="45"
              height="88"
              rx="18"
              fill={SOFT}
              stroke={ACCENT}
              strokeWidth="2"
            />
            <Label x={274} y={70}>
              SHARED
            </Label>
            <Chip x={258} y={77} width={32} label={2} active />
            <Chip x={258} y={108} width={32} label={4} active />
            <path d="M244 69 H252 M244 124 H252" stroke={ACCENT} strokeWidth="3" />
          </Marker>
        </>
      );
    case 'prep-arrays-merge-two-sorted-arrays':
      return (
        <>
          <Marker name={first}>
            <Label x={112} y={55}>
              destination shelves
            </Label>
            {[1, 3, '', '', ''].map((value, index) => (
              <Chip
                key={index}
                x={28 + index * 42}
                y={67}
                width={36}
                label={value || '·'}
                active={!value}
              />
            ))}
          </Marker>
          <Marker name={second}>
            <path d="M268 43 V99 H224" fill="none" stroke={ACCENT} strokeWidth="4" />
            <path d="M252 44 H283 L277 58 H258 Z" fill={SOFT} stroke={ACCENT} strokeWidth="2" />
            <Arrow x1={264} y1={103} x2={208} y2={103} markerId={arrowId} />
            <Label x={268} y={125} accent>
              fill ← back
            </Label>
          </Marker>
          <Marker name={third}>
            <Chip x={76} y={124} label={2} />
            <Chip x={115} y={124} label={4} active />
            <Label x={54} y={143}>
              source
            </Label>
            <Arrow x1={147} y1={138} x2={197} y2={114} markerId={arrowId} curve={12} />
          </Marker>
        </>
      );
    case 'prep-arrays-move-all-zeros-to-end':
      return (
        <>
          <Marker name={first}>
            {[4, 0, 2, 0].map((value, index) => (
              <Chip key={index} x={56 + index * 48} y={80} label={value} crossed={value === 0} />
            ))}
            <Arrow x1={162} y1={68} x2={113} y2={68} markerId={arrowId} curve={18} />
            <Label x={162} y={48} accent>
              READ
            </Label>
          </Marker>
          <Marker name={second}>
            <path d="M58 120 H112" stroke={GOOD} strokeWidth="5" />
            <path d="M113 114 V128" stroke={ACCENT} strokeWidth="3" />
            <Label x={113} y={145} accent>
              WRITE
            </Label>
          </Marker>
          <Marker name={third}>
            <circle cx="224" cy="95" r="12" fill="none" stroke={BAD} strokeWidth="2" />
            <circle cx="262" cy="95" r="12" fill="none" stroke={BAD} strokeWidth="2" />
            <Label x={243} y={133}>
              zeroes drift behind
            </Label>
          </Marker>
        </>
      );
    case 'prep-arrays-remove-duplicates-in-place':
      return (
        <>
          <Marker name={first}>
            {[1, 1, 2, 2, 3].map((value, index) => (
              <Chip
                key={index}
                x={38 + index * 47}
                y={83}
                label={value}
                crossed={index === 1 || index === 3}
              />
            ))}
            <Label x={160} y={128}>
              sorted labels expose repeats
            </Label>
          </Marker>
          <Marker name={second}>
            <circle cx="93" cy="54" r="16" fill={SOFT} stroke={ACCENT} strokeWidth="2" />
            <path d="M83 54 l7 7 l13 -15" fill="none" stroke={GOOD} strokeWidth="3" />
            <Label x={93} y={32} accent>
              STAMP
            </Label>
          </Marker>
          <Marker name={third}>
            <path d="M55 146 H265" stroke={MUTED} strokeWidth="2" />
            <path d="M55 142 V150 M196 139 V153" stroke={ACCENT} strokeWidth="3" />
            <Label x={126} y={163} accent>
              unique prefix
            </Label>
          </Marker>
        </>
      );
    case 'prep-arrays-reverse-array':
      return (
        <>
          <Marker name={first}>
            <path
              d="M45 76 q18 -22 34 0 l-8 26 l-30 -8 Z"
              fill={SOFT}
              stroke={ACCENT}
              strokeWidth="2"
            />
            <Label x={59} y={63} accent>
              LEFT
            </Label>
            <Arrow x1={78} y1={79} x2={119} y2={67} markerId={arrowId} curve={10} />
          </Marker>
          <Marker name={second}>
            <path
              d="M275 76 q-18 -22 -34 0 l8 26 l30 -8 Z"
              fill={SOFT}
              stroke={ACCENT}
              strokeWidth="2"
            />
            <Label x={261} y={63} accent>
              RIGHT
            </Label>
            <Arrow x1={242} y1={79} x2={201} y2={67} markerId={arrowId} curve={10} />
          </Marker>
          <Marker name={third}>
            {['A', 'B', 'C', 'D'].map((value, index) => (
              <Chip
                key={value}
                x={83 + index * 42}
                y={94}
                width={36}
                label={value}
                active={index === 0 || index === 3}
              />
            ))}
            <path
              d="M100 88 Q160 35 226 88"
              fill="none"
              stroke={ACCENT}
              strokeDasharray="5 4"
              strokeWidth="2"
            />
            <Label x={160} y={145}>
              mirror-swap, then close inward
            </Label>
          </Marker>
        </>
      );
    case 'prep-arrays-rotate-array':
      return (
        <>
          <Marker name={first}>
            <circle cx="160" cy="96" r="59" fill={PANEL} stroke={MUTED} strokeWidth="2" />
            <path d="M119 54 A59 59 0 0 1 215 70" fill="none" stroke={ACCENT} strokeWidth="4" />
            <Arrow x1={206} y1={61} x2={222} y2={77} markerId={arrowId} />
            <Label x={160} y={27} accent>
              1 · ALL
            </Label>
          </Marker>
          <Marker name={second}>
            <path d="M107 119 A57 57 0 0 0 160 153" fill="none" stroke={GOOD} strokeWidth="5" />
            <Label x={105} y={148} accent>
              2 · HEAD
            </Label>
          </Marker>
          <Marker name={third}>
            <path
              d="M160 153 A57 57 0 0 0 215 116"
              fill="none"
              stroke={ACCENT}
              strokeWidth="5"
              strokeDasharray="5 3"
            />
            <Label x={221} y={148} accent>
              3 · TAIL
            </Label>
            {['D', 'A', 'B', 'C'].map((value, index) => {
              const angle = (-90 + index * 90) * (Math.PI / 180);
              return (
                <Chip
                  key={value}
                  x={144 + Math.cos(angle) * 38}
                  y={80 + Math.sin(angle) * 38}
                  width={32}
                  label={value}
                />
              );
            })}
          </Marker>
        </>
      );
    case 'prep-arrays-next-permutation':
      return (
        <>
          <Marker name={first}>
            {[1, 5, 4, 3, 2].map((value, index) => (
              <g key={index}>
                <rect
                  x={45 + index * 47}
                  y={121 - value * 10}
                  width="34"
                  height={value * 10}
                  rx="4"
                  fill={index > 0 ? SOFT : PANEL}
                  stroke={index === 0 ? ACCENT : MUTED}
                  strokeWidth={index === 0 ? 2.5 : 1.4}
                />
                <Label x={62 + index * 47} y={138} accent={index === 0}>
                  {value}
                </Label>
              </g>
            ))}
            <Label x={203} y={58}>
              descending suffix
            </Label>
          </Marker>
          <Marker name={second}>
            <path d="M62 108 V69" stroke={ACCENT} strokeWidth="3" />
            <circle cx="62" cy="64" r="7" fill={ACCENT} />
            <Label x={62} y={48} accent>
              PIVOT
            </Label>
          </Marker>
          <Marker name={third}>
            <Arrow x1={72} y1={71} x2={242} y2={93} markerId={arrowId} curve={34} />
            <Label x={155} y={38} accent>
              smallest larger successor
            </Label>
            <path d="M105 148 H268" stroke={GOOD} strokeWidth="3" />
            <Label x={186} y={160}>
              then straighten tail
            </Label>
          </Marker>
        </>
      );
    case 'prep-arrays-max-sum-of-subarray-size-k':
      return (
        <>
          <Marker name={first}>
            <rect
              x="55"
              y="62"
              width="206"
              height="76"
              rx="25"
              fill={PANEL}
              stroke={ACCENT}
              strokeWidth="2.5"
            />
            {[4, 2, 7].map((value, index) => (
              <Chip key={value} x={76 + index * 51} y={82} label={value} active />
            ))}
            <Label x={153} y={153} accent>
              exactly k = 3 seats
            </Label>
          </Marker>
          <Marker name={second}>
            <rect
              x="222"
              y="28"
              width="67"
              height="42"
              rx="10"
              fill={SOFT}
              stroke={ACCENT}
              strokeWidth="2"
            />
            <Label x={255} y={43}>
              SUM
            </Label>
            <Label x={255} y={60} accent size={14}>
              13
            </Label>
          </Marker>
          <Marker name={third}>
            <Chip x={18} y={85} label={1} />
            <Arrow x1={52} y1={100} x2={71} y2={100} markerId={arrowId} muted />
            <Chip x={270} y={85} label={5} />
            <Arrow x1={264} y1={100} x2={239} y2={100} markerId={arrowId} />
            <Label x={35} y={132}>
              exit
            </Label>
            <Label x={285} y={132} accent>
              enter
            </Label>
          </Marker>
        </>
      );
    case 'max-subarray-sum-k':
      return (
        <>
          <Marker name={first}>
            <Chip x={28} y={82} label={3} />
            <Arrow x1={62} y1={97} x2={89} y2={97} markerId={arrowId} muted />
            <Label x={45} y={126}>
              EXIT
            </Label>
          </Marker>
          <Marker name={second}>
            <rect
              x="88"
              y="68"
              width="142"
              height="60"
              rx="18"
              fill={PANEL}
              stroke={ACCENT}
              strokeWidth="2.5"
            />
            {[1, 6, 2].map((value, index) => (
              <Chip key={value} x={99 + index * 41} y={83} width={34} label={value} active />
            ))}
            <Chip x={259} y={82} label={5} active />
            <Arrow x1={255} y1={97} x2={233} y2={97} markerId={arrowId} />
            <Label x={276} y={126} accent>
              ENTER
            </Label>
          </Marker>
          <Marker name={third}>
            <path d="M135 48 H185" stroke={ACCENT} strokeWidth="3" />
            <path d="M160 31 V65" stroke={ACCENT} strokeWidth="2" />
            <circle cx="160" cy="28" r="14" fill={SOFT} stroke={ACCENT} strokeWidth="2" />
            <Label x={160} y={32} accent>
              ?
            </Label>
            <Label x={160} y={150} accent>
              COMPARE
            </Label>
          </Marker>
        </>
      );
    case 'longest-substring':
      return (
        <>
          <Marker name={first}>
            <path
              d="M54 72 l12 -12 l12 12 l12 -12 l12 12 l12 -12 l12 12"
              fill="none"
              stroke={MUTED}
              strokeWidth="2"
            />
            <path
              d="M194 72 l12 -12 l12 12 l12 -12 l12 12 l12 -12 l12 12"
              fill="none"
              stroke={MUTED}
              strokeWidth="2"
            />
            <rect
              x="58"
              y="72"
              width="204"
              height="63"
              rx="18"
              fill={PANEL}
              stroke={ACCENT}
              strokeWidth="2.5"
            />
            {['A', 'B', 'C'].map((value, index) => (
              <Chip key={value} x={78 + index * 49} y={87} label={value} active />
            ))}
          </Marker>
          <Marker name={second}>
            <Chip x={226} y={87} label="A" crossed active />
            <path
              d="M94 82 Q160 31 242 82"
              fill="none"
              stroke={BAD}
              strokeDasharray="4 4"
              strokeWidth="2"
            />
            <Label x={174} y={40} accent>
              DUPLICATE A
            </Label>
          </Marker>
          <Marker name={third}>
            <path
              d="M67 67 V138 M67 139 H125 M125 133 V145"
              fill="none"
              stroke={GOOD}
              strokeWidth="3"
            />
            <Arrow x1={72} y1={146} x2={119} y2={146} markerId={arrowId} />
            <Label x={92} y={160} accent>
              left jumps
            </Label>
          </Marker>
        </>
      );
    default:
      return null;
  }
}
