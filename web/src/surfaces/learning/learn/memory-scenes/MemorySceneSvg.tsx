import { useId, type CSSProperties } from 'react';
import type { ArrayMemoryProblemId } from '@/content/memorizeArrayData';
import { MEMORY_SCENE_VISUALS, type MemorySceneVisualSpec } from './memorySceneVisuals';
import {
  ACCENT,
  Arrow,
  BAD,
  Bar,
  Chip,
  GOOD,
  INK,
  Label,
  Marker,
  MUTED,
  PANEL,
  Rail,
  SceneArrowMarker,
  SOFT,
  Star,
  TONE_COLOR,
} from './sceneSvgMarks';
import { UnsortedTwoSumMemoryScene } from './UnsortedTwoSumMemoryScene';

export type MemorySceneSvgProps = {
  problemId: ArrayMemoryProblemId;
  className?: string;
  decorative?: boolean;
  /** When false, omit the outer card chrome so the art can sit flush in a host panel. */
  framed?: boolean;
  emphasis?: 'story' | 'algorithm';
};

type SceneStyle = CSSProperties & { '--scene-accent': string };

function renderScene(
  problemId: ArrayMemoryProblemId,
  arrowId: string,
  spec: MemorySceneVisualSpec,
) {
  const [first, second, third] = spec.markers;

  switch (problemId) {
    case 'prep-arrays-two-sum':
      return null;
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
  }
}

export function MemorySceneSvg({
  problemId,
  className,
  decorative = false,
  framed = true,
  emphasis = 'story',
}: MemorySceneSvgProps) {
  const instanceId = useId().replaceAll(':', '');

  if (problemId === 'prep-arrays-two-sum') {
    return (
      <UnsortedTwoSumMemoryScene
        {...(className ? { className } : {})}
        decorative={decorative}
        framed={framed}
        emphasis={emphasis}
      />
    );
  }

  const titleId = `memory-scene-title-${instanceId}`;
  const descriptionId = `memory-scene-description-${instanceId}`;
  const arrowId = `memory-scene-arrow-${instanceId}`;
  const spec = MEMORY_SCENE_VISUALS[problemId];
  const style: SceneStyle = {
    '--scene-accent': TONE_COLOR[spec.tone],
    color: INK,
    display: 'block',
    height: 'auto',
    maxWidth: '100%',
    width: '100%',
  };

  return (
    <svg
      aria-hidden={decorative || undefined}
      aria-labelledby={decorative ? undefined : `${titleId} ${descriptionId}`}
      className={className}
      data-memory-framed={framed ? undefined : 'false'}
      data-memory-markers={spec.markers.join(' ')}
      data-memory-scene={problemId}
      data-scene-key={spec.sceneKey}
      focusable="false"
      preserveAspectRatio="xMidYMid meet"
      role={decorative ? undefined : 'img'}
      style={style}
      viewBox={framed ? '0 0 320 200' : '0 0 320 168'}
      xmlns="http://www.w3.org/2000/svg"
    >
      <title id={titleId}>{spec.title}</title>
      <desc id={descriptionId}>{spec.description}</desc>
      <defs>
        <SceneArrowMarker id={arrowId} />
      </defs>
      {framed ? (
        <>
          <rect
            x="2"
            y="2"
            width="316"
            height="196"
            rx="20"
            fill={PANEL}
            stroke="var(--border, currentColor)"
            strokeOpacity="0.72"
          />
          <path
            d="M20 168 C76 151 118 178 172 163 C222 149 267 162 300 144"
            fill="none"
            stroke={ACCENT}
            strokeOpacity="0.1"
            strokeWidth="24"
          />
        </>
      ) : null}
      <g
        data-memory-markers={spec.markers.join(' ')}
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {renderScene(problemId, arrowId, spec)}
      </g>
      {framed ? (
        <>
          <rect x="31" y="174" width="258" height="18" rx="9" fill={SOFT} stroke="none" />
          <text
            x="160"
            y="187"
            fill={ACCENT}
            fontFamily="inherit"
            fontSize="9"
            fontWeight="800"
            letterSpacing="0.025em"
            textAnchor="middle"
          >
            {emphasis === 'algorithm' ? spec.memoryHook : spec.title}
          </text>
        </>
      ) : null}
    </svg>
  );
}

export { MEMORY_SCENE_VISUALS };
export type { MemorySceneVisualSpec };
