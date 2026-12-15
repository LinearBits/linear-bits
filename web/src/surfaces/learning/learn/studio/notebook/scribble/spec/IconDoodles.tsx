import type { ReactNode } from 'react';
import {
  Backpack,
  Box,
  Hand,
  Hatch,
  Ink,
  Star,
  Wash,
  WaterBottle,
  type InkTone,
} from '../ScribbleDoodles';
import { roughEllipse, roughLine, roughRect, roughRoundRect } from '../scribbleInk';
import type { SpecIcon, SpecTone } from './scribbleSpec';

/* Generic doodle props for spec scenes. Each icon is drawn in a 100 × 100 box:
   ink outlines first, then a coloured-pencil fill in the prop's tone. */

interface IconProps {
  tone: SpecTone;
  t: number;
}

const ICONS: Record<SpecIcon, (props: IconProps) => ReactNode> = {
  person: ({ tone, t }) => (
    <>
      <Hatch x={38} y={42} w={24} h={28} tone={tone} delay={t + 0.4} />
      <Wash d={roughEllipse(50, 24, 13, 13)} tone="paper" delay={t} />
      <Ink d={roughEllipse(50, 24, 13, 13)} delay={t} />
      <Wash d={roughEllipse(45, 22, 1.8, 2)} tone="ink" delay={t + 0.3} />
      <Wash d={roughEllipse(55, 22, 1.8, 2)} tone="ink" delay={t + 0.3} />
      <Ink d="M44 29q6 5 12 0" width={1.8} delay={t + 0.35} />
      <Ink d={roughRoundRect(36, 40, 28, 32, 8)} delay={t + 0.2} />
      <Ink d="M36 48Q24 54 22 64M64 48Q76 54 78 64" delay={t + 0.3} />
      <Ink d="M44 72L38 94M56 72L62 94" delay={t + 0.4} />
    </>
  ),
  robot: ({ tone, t }) => (
    <>
      <Hatch x={28} y={52} w={44} h={30} tone={tone} delay={t + 0.4} />
      <Ink d="M50 14V5" delay={t} />
      <Wash d={roughEllipse(50, 5, 3.5, 3.5)} tone={tone} delay={t + 0.1} />
      <Ink d={roughRoundRect(30, 14, 40, 30, 6)} delay={t} />
      <Wash d={roughEllipse(42, 28, 3.5, 3.5)} tone="ink" delay={t + 0.3} />
      <Wash d={roughEllipse(58, 28, 3.5, 3.5)} tone="ink" delay={t + 0.3} />
      <Ink d="M42 37h16" width={1.8} delay={t + 0.35} />
      <Ink d={roughRoundRect(24, 48, 52, 38, 6)} delay={t + 0.2} />
      <Ink d="M24 58H12V74M76 58H88V74" delay={t + 0.35} />
      <Ink d="M36 86V96M64 86V96" delay={t + 0.4} />
    </>
  ),
  house: ({ tone, t }) => (
    <>
      <Hatch x={22} y={22} w={56} h={24} tone={tone} gap={7} delay={t + 0.45} />
      <Ink d="M12 48L50 16L88 48" width={2.8} delay={t} />
      <Ink d={roughRect(22, 46, 56, 46)} delay={t + 0.15} />
      <Ink d={roughRect(44, 64, 14, 28)} delay={t + 0.3} />
      <Ink d={roughRect(28, 56, 12, 12)} width={1.8} delay={t + 0.35} />
      <Ink d={roughRect(64, 56, 10, 12)} width={1.8} delay={t + 0.4} />
      <Ink d="M68 30V18h8v18" width={2} delay={t + 0.3} />
    </>
  ),
  building: ({ tone, t }) => (
    <>
      <Hatch x={30} y={12} w={40} h={80} tone={tone} gap={8} opacity={0.3} delay={t + 0.5} />
      <Ink d={roughRect(28, 10, 44, 84)} width={2.6} delay={t} />
      {[22, 38, 54].flatMap((y) =>
        [36, 54].map((x) => (
          <Ink key={`${x}-${y}`} d={roughRect(x, y, 10, 9)} width={1.6} delay={t + 0.3} />
        )),
      )}
      <Ink d={roughRect(44, 74, 12, 20)} width={2} delay={t + 0.4} />
    </>
  ),
  door: ({ tone, t }) => (
    <>
      <Hatch x={32} y={14} w={36} h={76} tone={tone} gap={7} delay={t + 0.4} />
      <Ink d={roughRoundRect(28, 10, 44, 84, 8)} width={2.6} delay={t} />
      <Ink d={roughRect(36, 20, 28, 26)} width={1.6} delay={t + 0.25} />
      <Ink d={roughRect(36, 54, 28, 30)} width={1.6} delay={t + 0.3} />
      <Wash d={roughEllipse(64, 52, 3, 3)} tone="ink" delay={t + 0.45} />
    </>
  ),
  key: ({ tone, t }) => (
    <>
      <Hatch x={16} y={36} w={28} h={28} tone={tone} gap={5} delay={t + 0.4} />
      <Ink d={roughEllipse(30, 50, 16, 16)} width={2.6} delay={t} />
      <Wash d={roughEllipse(30, 50, 5, 5)} tone="paper" delay={t + 0.4} />
      <Ink d={roughEllipse(30, 50, 5, 5)} width={1.8} delay={t + 0.4} />
      <Ink d={roughLine(46, 50, 88, 50)} width={3} delay={t + 0.2} />
      <Ink d="M76 50V62M86 50V60" width={3} delay={t + 0.35} />
    </>
  ),
  lock: ({ tone, t }) => (
    <>
      <Hatch x={28} y={48} w={44} h={36} tone={tone} delay={t + 0.4} />
      <Ink d="M34 46V32Q34 14 50 14Q66 14 66 32V46" width={3} delay={t} />
      <Ink d={roughRoundRect(24, 44, 52, 44, 8)} width={2.6} delay={t + 0.15} />
      <Wash d={roughEllipse(50, 62, 5, 5)} tone="ink" delay={t + 0.4} />
      <Ink d="M50 66V76" width={3} delay={t + 0.45} />
    </>
  ),
  coin: ({ tone, t }) => (
    <>
      <Hatch x={22} y={24} w={56} h={56} tone={tone} gap={6} delay={t + 0.4} />
      <Ink d={roughEllipse(50, 52, 32, 32)} width={2.6} delay={t} />
      <Ink d={roughEllipse(50, 52, 23, 23)} width={1.6} delay={t + 0.2} />
      <Hand x={50} y={62} size={28} anchor="middle" delay={t + 0.4}>
        ¢
      </Hand>
    </>
  ),
  gem: ({ tone, t }) => (
    <>
      <Hatch x={34} y={30} w={32} h={40} tone={tone} gap={5} delay={t + 0.4} />
      <Ink d="M28 34L42 18L58 18L72 34L50 86Z" width={2.6} delay={t} />
      <Ink d="M28 34H72M42 18L50 34L58 18M50 34V86" width={1.6} delay={t + 0.3} />
    </>
  ),
  gift: ({ tone, t }) => (
    <>
      <Hatch x={22} y={44} w={56} h={44} tone={tone} delay={t + 0.4} />
      <Ink d={roughRect(20, 42, 60, 48)} width={2.6} delay={t} />
      <Wash d={roughRect(16, 30, 68, 14)} tone="paper" delay={t + 0.15} />
      <Ink d={roughRect(16, 30, 68, 14)} delay={t + 0.15} />
      <Ink d="M50 30V90" width={3} delay={t + 0.3} />
      <Ink d="M50 30Q36 10 30 22Q28 30 50 30Q72 30 70 22Q64 10 50 30" delay={t + 0.4} />
    </>
  ),
  box: ({ tone, t }) => (
    <>
      <Hatch x={24} y={40} w={44} h={44} tone={tone} delay={t + 0.4} />
      <Ink d={roughRect(22, 38, 48, 48)} width={2.6} delay={t} />
      <Ink d="M22 38L36 24L84 24L70 38M70 86L84 72L84 24" delay={t + 0.2} />
      <Ink d="M38 38L52 24" width={1.6} delay={t + 0.35} />
    </>
  ),
  backpack: ({ t }) => <Backpack x={10} y={0} scale={0.66} delay={t} />,
  book: ({ tone, t }) => (
    <>
      <Hatch x={16} y={26} w={30} h={52} tone={tone} gap={6} delay={t + 0.4} />
      <Ink
        d="M50 26Q30 16 12 22L12 82Q30 76 50 86Q70 76 88 82L88 22Q70 16 50 26Z"
        width={2.6}
        delay={t}
        dur={0.8}
      />
      <Ink d="M50 26V86" delay={t + 0.3} />
      <Ink d="M58 38q12 -4 22 0M58 50q12 -4 22 0M58 62q12 -4 22 0" width={1.5} delay={t + 0.45} />
    </>
  ),
  clock: ({ tone, t }) => (
    <>
      <Hatch x={22} y={24} w={56} h={56} tone={tone} gap={8} opacity={0.3} delay={t + 0.4} />
      <Ink d={roughEllipse(50, 52, 34, 34)} width={2.8} delay={t} />
      <Ink d="M50 52V30M50 52L64 60" width={3} delay={t + 0.3} />
      <Ink d="M50 20v5M50 79v5M18 52h5M77 52h5" width={2} delay={t + 0.4} />
    </>
  ),
  flag: ({ tone, t }) => (
    <>
      <Hatch x={32} y={16} w={50} h={28} tone={tone} gap={6} delay={t + 0.4} />
      <Ink d="M30 92V10" width={3} delay={t} />
      <Ink d="M30 14Q46 6 58 16T86 16L86 46Q70 38 58 48T30 44" delay={t + 0.2} />
    </>
  ),
  map: ({ tone, t }) => (
    <>
      <Hatch x={40} y={26} w={20} h={52} tone={tone} gap={6} delay={t + 0.4} />
      <Ink d="M12 26L38 18L62 26L88 18L88 78L62 86L38 78L12 86Z" width={2.6} delay={t} />
      <Ink d="M38 18V78M62 26V86" width={1.6} delay={t + 0.25} />
      <Ink d="M20 70Q36 50 50 60T76 36" tone="red" width={2} dashed delay={t + 0.45} />
      <Ink d="M72 30l8 8M80 30l-8 8" tone="red" width={2.6} delay={t + 0.6} />
    </>
  ),
  tree: ({ tone, t }) => (
    <>
      <Hatch x={24} y={18} w={52} h={46} tone={tone} gap={6} delay={t + 0.4} />
      <Ink d={roughEllipse(50, 40, 30, 26)} width={2.6} delay={t} />
      <Ink d="M44 64L42 92H58L56 64" delay={t + 0.25} />
    </>
  ),
  mountain: ({ tone, t }) => (
    <>
      <Hatch x={22} y={50} w={60} h={36} tone={tone} gap={7} delay={t + 0.4} />
      <Ink d="M6 88L38 28L52 50L64 34L94 88Z" width={2.6} delay={t} />
      <Ink d="M30 44L38 28L46 44L40 40Z" width={1.8} delay={t + 0.3} />
      <Ink d="M64 34V16l10 4l-10 4" tone="red" width={2} delay={t + 0.45} />
    </>
  ),
  island: ({ tone, t }) => (
    <>
      <Hatch x={22} y={64} w={56} h={14} tone="yellow" gap={5} delay={t + 0.4} />
      <Ink d="M16 78Q50 52 84 78" width={2.6} delay={t} />
      <Ink d="M6 86q8 -6 16 0t16 0t16 0t16 0t16 0" tone="blue" width={2.2} delay={t + 0.2} />
      <Ink d="M52 70Q50 48 58 30" width={3} delay={t + 0.3} />
      <Ink
        d="M58 30Q44 20 34 30M58 30Q72 18 82 28M58 30Q64 40 70 48"
        tone={tone}
        width={2.6}
        delay={t + 0.45}
      />
    </>
  ),
  water: ({ tone, t }) => (
    <>
      <Hatch x={22} y={56} w={56} h={28} tone={tone} gap={5} delay={t + 0.4} />
      <Ink d="M50 12Q74 44 70 58Q66 76 50 76Q34 76 30 58Q26 44 50 12Z" width={2.6} delay={t} />
      <Ink d="M10 88q10 -7 20 0t20 0t20 0t20 0" tone={tone} width={2.4} delay={t + 0.3} />
    </>
  ),
  rocket: ({ tone, t }) => (
    <>
      <Hatch x={38} y={30} w={24} h={34} tone={tone} gap={5} delay={t + 0.4} />
      <Ink d="M50 6Q70 28 66 66L34 66Q30 28 50 6Z" width={2.6} delay={t} />
      <Wash d={roughEllipse(50, 36, 7, 7)} tone="paper" delay={t + 0.3} />
      <Ink d={roughEllipse(50, 36, 7, 7)} width={1.8} delay={t + 0.3} />
      <Ink d="M34 56L22 72L34 70M66 56L78 72L66 70" delay={t + 0.4} />
      <Ink d="M40 70l4 12l6 -8l6 10l4 -14" tone="orange" width={2.4} delay={t + 0.55} />
    </>
  ),
  car: ({ tone, t }) => (
    <>
      <Hatch x={14} y={50} w={74} h={14} tone={tone} gap={6} delay={t + 0.4} />
      <Ink d="M8 66L14 50L32 46L42 32L68 32L80 46L92 50L92 66Z" width={2.6} delay={t} />
      <Ink d="M44 36L38 46H62V36M66 36L74 46" width={1.6} delay={t + 0.3} />
      {[28, 74].map((cx) => (
        <g key={cx}>
          <Wash d={roughEllipse(cx, 68, 9, 9)} tone="paper" delay={t + 0.35} />
          <Ink d={roughEllipse(cx, 68, 9, 9)} width={2.6} delay={t + 0.35} />
        </g>
      ))}
    </>
  ),
  stairs: ({ tone, t }) => (
    <>
      <Hatch x={12} y={30} w={76} h={58} tone={tone} gap={7} opacity={0.3} delay={t + 0.4} />
      <Ink d="M8 92V76H28V60H48V44H68V28H90V92Z" width={2.6} delay={t} dur={0.8} />
      <Ink d="M80 28V12l9 4l-9 4" tone="red" width={2} delay={t + 0.5} />
    </>
  ),
  chart: ({ tone, t }) => (
    <>
      <Ink d="M14 10V88H92" width={2.6} delay={t} />
      <Ink d="M18 72L34 52L50 62L66 30L86 42" tone={tone} width={3} delay={t + 0.25} />
      {(
        [
          [34, 52],
          [50, 62],
          [66, 30],
        ] as const
      ).map(([cx, cy]) => (
        <Wash key={cx} d={roughEllipse(cx, cy, 3.5, 3.5)} tone="ink" delay={t + 0.5} />
      ))}
    </>
  ),
  magnifier: ({ tone, t }) => (
    <>
      <Hatch x={24} y={24} w={36} h={36} tone={tone} gap={6} opacity={0.3} delay={t + 0.4} />
      <Ink d={roughEllipse(42, 42, 22, 22)} width={2.8} delay={t} />
      <Ink d={roughLine(58, 58, 88, 88)} width={6} delay={t + 0.25} />
      <Ink d="M32 34q4 -6 10 -6" width={1.8} delay={t + 0.4} />
    </>
  ),
  bulb: ({ tone, t }) => (
    <>
      <Hatch x={30} y={16} w={40} h={40} tone={tone} gap={6} delay={t + 0.4} />
      <Ink
        d="M50 10Q76 10 76 38Q76 52 62 62L62 72L38 72L38 62Q24 52 24 38Q24 10 50 10Z"
        width={2.6}
        delay={t}
      />
      <Ink d="M40 80H60M43 88H57" width={2.4} delay={t + 0.3} />
      <Ink d="M10 34H4M96 34H90M18 10l-5 -5M82 10l5 -5" tone={tone} width={2} delay={t + 0.5} />
    </>
  ),
  ticket: ({ tone, t }) => (
    <>
      <Hatch x={14} y={34} w={72} h={32} tone={tone} gap={6} delay={t + 0.4} />
      <Ink d="M10 30H90V44Q82 50 90 56V70H10V56Q18 50 10 44Z" width={2.6} delay={t} />
      <Ink d="M66 32V68" width={1.6} dashed delay={t + 0.3} />
      <Star cx={38} cy={50} r={8} delay={t + 0.45} />
    </>
  ),
  puzzle: ({ tone, t }) => (
    <>
      <Hatch x={22} y={32} w={56} h={56} tone={tone} gap={6} delay={t + 0.4} />
      <Ink
        d="M20 30H40Q40 16 50 16Q60 16 60 30H80V50Q94 50 94 60Q94 70 80 70V90H20Z"
        width={2.6}
        delay={t}
        dur={0.8}
      />
    </>
  ),
  letters: ({ tone, t }) => (
    <>
      {['A', 'B', 'C'].map((letter, index) => (
        <g key={letter}>
          <Hatch
            x={8 + index * 30}
            y={34}
            w={24}
            h={32}
            tone={tone}
            gap={6}
            opacity={0.3}
            delay={t + 0.3}
          />
          <Ink
            d={roughRoundRect(6 + index * 30, 32, 28, 36, 5)}
            width={2.2}
            delay={t + index * 0.12}
          />
          <Hand x={20 + index * 30} y={58} size={22} anchor="middle" delay={t + 0.3 + index * 0.1}>
            {letter}
          </Hand>
        </g>
      ))}
    </>
  ),
  bomb: ({ tone, t }) => (
    <>
      <Hatch x={22} y={36} w={44} h={44} tone={tone} gap={5} delay={t + 0.4} />
      <Ink d={roughEllipse(44, 58, 26, 26)} width={2.8} delay={t} />
      <Ink d="M58 36Q66 20 78 22" width={2.4} delay={t + 0.25} />
      <Ink d="M80 12v8M88 22h-8M86 14l-6 6" tone="orange" width={2.2} delay={t + 0.45} />
    </>
  ),
  crown: ({ tone, t }) => (
    <>
      <Hatch x={20} y={40} w={60} h={34} tone={tone} gap={6} delay={t + 0.4} />
      <Ink d="M14 76L20 32L36 54L50 24L64 54L80 32L86 76Z" width={2.6} delay={t} />
      <Ink d={roughLine(14, 86, 86, 86)} width={3} delay={t + 0.3} />
      <Wash d={roughEllipse(50, 64, 4, 4)} tone="red" delay={t + 0.5} />
    </>
  ),
  bottle: ({ t }) => <WaterBottle x={0} y={0} delay={t} />,
  cards: ({ tone, t }) => (
    <>
      <g transform="rotate(-12 50 60)">
        <Wash d={roughRoundRect(22, 22, 40, 58, 6)} tone="paper" delay={t} />
        <Ink d={roughRoundRect(22, 22, 40, 58, 6)} width={2.2} delay={t} />
      </g>
      <g transform="rotate(10 50 60)">
        <Wash d={roughRoundRect(40, 18, 40, 58, 6)} tone="paper" delay={t + 0.2} />
        <Hatch x={44} y={22} w={32} h={50} tone={tone} gap={7} opacity={0.3} delay={t + 0.4} />
        <Ink d={roughRoundRect(40, 18, 40, 58, 6)} width={2.2} delay={t + 0.2} />
        <Ink
          d="M60 40q-6 -8 -10 0q0 6 10 14q10 -8 10 -14q-4 -8 -10 0"
          tone="red"
          width={2}
          delay={t + 0.5}
        />
      </g>
    </>
  ),
  shelf: ({ tone, t }) => (
    <>
      <Ink d={roughRect(10, 10, 80, 84)} width={2.6} delay={t} />
      <Ink d="M10 52H90" width={2.2} delay={t + 0.2} />
      {[
        [16, 22, 10],
        [28, 28, 12],
        [42, 18, 9],
        [54, 26, 14],
        [18, 62, 12],
        [32, 66, 10],
        [44, 58, 16],
      ].map(([x, y, w]) => (
        <g key={`${x}-${y}`}>
          <Hatch
            x={x! + 1}
            y={y! + 1}
            w={w! - 2}
            h={(y! < 52 ? 52 : 94) - y! - 2}
            tone={tone}
            gap={4}
            delay={t + 0.4}
          />
          <Ink d={roughRect(x!, y!, w!, (y! < 52 ? 52 : 94) - y!)} width={1.6} delay={t + 0.3} />
        </g>
      ))}
    </>
  ),
  phone: ({ tone, t }) => (
    <>
      <Hatch x={36} y={18} w={28} h={60} tone={tone} gap={6} opacity={0.3} delay={t + 0.4} />
      <Ink d={roughRoundRect(30, 8, 40, 86, 8)} width={2.6} delay={t} />
      <Ink d={roughRect(36, 16, 28, 62)} width={1.6} delay={t + 0.25} />
      <Wash d={roughEllipse(50, 86, 3, 3)} tone="ink" delay={t + 0.4} />
    </>
  ),
  trophy: ({ tone, t }) => (
    <>
      <Hatch x={32} y={18} w={36} h={36} tone={tone} gap={5} delay={t + 0.4} />
      <Ink d="M30 14H70V36Q70 60 50 62Q30 60 30 36Z" width={2.6} delay={t} />
      <Ink d="M30 22Q14 22 18 36Q22 46 32 44M70 22Q86 22 82 36Q78 46 68 44" delay={t + 0.25} />
      <Ink d="M50 62V76M34 90H66V80H34Z" width={2.4} delay={t + 0.35} />
    </>
  ),
  calendar: ({ tone, t }) => (
    <>
      <Hatch x={16} y={22} w={68} h={13} tone={tone} gap={5} delay={t + 0.4} />
      <Ink d={roughRoundRect(12, 18, 76, 72, 6)} width={2.6} delay={t} />
      <Ink d="M12 36H88" width={2} delay={t + 0.2} />
      <Ink d="M32 10V24M68 10V24" width={3} delay={t + 0.25} />
      <Ink d="M12 54H88M12 72H88M37 36V90M63 36V90" width={1.4} delay={t + 0.35} />
      <Ink d={roughEllipse(50, 63, 10, 7)} tone="red" width={2.2} delay={t + 0.55} />
    </>
  ),
  dice: ({ tone, t }) => (
    <>
      <Hatch x={22} y={22} w={56} h={56} tone={tone} gap={6} opacity={0.3} delay={t + 0.4} />
      <Ink d={roughRoundRect(20, 20, 60, 60, 10)} width={2.6} delay={t} />
      {[35, 50, 65].map((c) => (
        <Wash key={c} d={roughEllipse(c, c, 4.5, 4.5)} tone="ink" delay={t + 0.3 + c / 200} />
      ))}
    </>
  ),
  server: ({ tone, t }) => (
    <>
      <Hatch x={24} y={12} w={52} h={74} tone={tone} gap={7} opacity={0.3} delay={t + 0.4} />
      {[10, 37, 64].map((y, index) => (
        <g key={y}>
          <Ink d={roughRoundRect(20, y, 60, 22, 4)} width={2.4} delay={t + index * 0.12} />
          <Ink d={`M28 ${y + 11}h22`} width={1.6} delay={t + 0.3 + index * 0.1} />
          <Wash d={roughEllipse(68, y + 11, 3, 3)} tone="green" delay={t + 0.5 + index * 0.1} />
        </g>
      ))}
    </>
  ),
  folder: ({ tone, t }) => (
    <>
      <Hatch x={14} y={38} w={72} h={42} tone={tone} gap={6} delay={t + 0.4} />
      <Ink d="M10 84V28Q10 24 14 24H40L48 32H86Q90 32 90 36V84Z" width={2.6} delay={t} />
      <Ink d="M10 42H90" width={1.6} delay={t + 0.25} />
    </>
  ),
  camera: ({ tone, t }) => (
    <>
      <Hatch x={16} y={34} w={68} h={46} tone={tone} gap={6} opacity={0.35} delay={t + 0.4} />
      <Ink d={roughRoundRect(12, 30, 76, 54, 8)} width={2.6} delay={t} />
      <Ink d="M34 30L40 20H60L66 30" width={2.4} delay={t + 0.15} />
      <Wash d={roughEllipse(50, 57, 17, 17)} tone="paper" delay={t + 0.25} />
      <Ink d={roughEllipse(50, 57, 17, 17)} width={2.6} delay={t + 0.25} />
      <Ink d={roughEllipse(50, 57, 8, 8)} width={1.6} delay={t + 0.4} />
      <Wash d={roughEllipse(77, 40, 3.5, 3.5)} tone="yellow" delay={t + 0.5} />
    </>
  ),
  roller: ({ tone, t }) => (
    <>
      <Hatch x={16} y={14} w={60} h={20} tone={tone} gap={5} delay={t + 0.4} />
      <Ink d={roughRoundRect(14, 12, 64, 24, 8)} width={2.6} delay={t} />
      <Ink d="M78 24H88V48H50V62" width={2.4} delay={t + 0.2} />
      <Ink d={roughRoundRect(45, 62, 10, 30, 3)} width={2.4} delay={t + 0.35} />
    </>
  ),
  chain: ({ tone, t }) => (
    <>
      <Hatch x={14} y={42} w={72} h={16} tone={tone} gap={6} opacity={0.35} delay={t + 0.4} />
      <Ink d={roughRoundRect(8, 36, 48, 28, 14)} width={3} delay={t} />
      <Ink d={roughRoundRect(44, 36, 48, 28, 14)} width={3} delay={t + 0.2} />
    </>
  ),
  scroll: ({ tone, t }) => (
    <>
      <Hatch x={26} y={18} w={50} h={64} tone={tone} gap={8} opacity={0.25} delay={t + 0.4} />
      <Ink d="M22 14H74Q82 14 82 22V86H30Q22 86 22 78Z" width={2.6} delay={t} />
      <Ink d="M32 30H72M32 44H72M32 58H64M32 72H70" width={1.6} delay={t + 0.3} />
    </>
  ),
  plates: ({ tone, t }) => (
    <>
      <Hatch x={20} y={30} w={60} h={8} tone={tone} gap={4} delay={t + 0.5} />
      {[80, 66, 52, 38].map((y, index) => (
        <g key={y}>
          <Wash d={roughRoundRect(16, y - 10, 68, 12, 6)} tone="paper" delay={t + index * 0.12} />
          <Ink d={roughRoundRect(16, y - 10, 68, 12, 6)} width={2.2} delay={t + index * 0.12} />
        </g>
      ))}
      <Ink d="M50 6V20M43 13L50 20L57 13" tone={tone} width={2.4} delay={t + 0.6} />
    </>
  ),
  scale: ({ tone, t }) => (
    <>
      <Hatch x={6} y={54} w={18} h={7} tone={tone} gap={4} delay={t + 0.5} />
      <Hatch x={78} y={54} w={18} h={7} tone={tone} gap={4} delay={t + 0.5} />
      <Ink d="M50 16V86M30 88H70" width={3} delay={t} />
      <Ink d="M14 26H86" width={2.6} delay={t + 0.15} />
      <Ink d="M14 26L6 54M14 26L22 54M86 26L78 54M86 26L94 54" width={1.4} delay={t + 0.25} />
      <Ink d="M4 54Q14 66 24 54ZM76 54Q86 66 96 54Z" width={2.4} delay={t + 0.35} />
      <Wash d={roughEllipse(50, 14, 4, 4)} tone={tone} delay={t + 0.4} />
    </>
  ),
  envelope: ({ tone, t }) => (
    <>
      <Hatch x={14} y={30} w={72} h={44} tone={tone} gap={6} opacity={0.3} delay={t + 0.4} />
      <Ink d={roughRect(12, 26, 76, 52)} width={2.6} delay={t} />
      <Ink d="M12 26L50 56L88 26" width={2.2} delay={t + 0.25} />
    </>
  ),
  tictactoe: ({ tone, t }) => (
    <>
      <Ink d="M38 12V88M62 12V88M12 38H88M12 62H88" width={2.6} delay={t} />
      <Ink
        d="M18 18l14 14M32 18l-14 14M68 68l14 14M82 68l-14 14"
        tone={tone}
        width={3}
        delay={t + 0.3}
      />
      <Ink d={roughEllipse(50, 50, 8, 8)} width={2.6} delay={t + 0.45} />
    </>
  ),
};

/** A generic prop doodle, top-left at (x, y), 100 units square before scaling. */
export function IconDoodle({
  icon,
  x,
  y,
  scale = 1,
  tone,
  delay = 0,
  faded = false,
}: {
  icon: SpecIcon;
  x: number;
  y: number;
  scale?: number;
  tone: SpecTone;
  delay?: number;
  faded?: boolean;
}) {
  const draw = ICONS[icon];
  return (
    <g
      transform={`translate(${x} ${y}) scale(${scale})`}
      style={faded ? { opacity: 0.4 } : undefined}
    >
      {draw({ tone, t: delay })}
    </g>
  );
}

/** Pencil tag in the corner of a doodle. */
export function Badge({
  x,
  y,
  text,
  tone,
  delay = 0,
}: {
  x: number;
  y: number;
  text: string;
  tone: InkTone;
  delay?: number;
}) {
  const w = Math.max(26, text.length * 9 + 12);
  return (
    <g>
      <Wash d={roughRoundRect(x - w / 2, y - 13, w, 24, 10)} tone="card" delay={delay} />
      <Box
        x={x - w / 2}
        y={y - 13}
        w={w}
        h={24}
        radius={10}
        width={1.8}
        tone={tone}
        delay={delay}
      />
      <Hand x={x} y={y + 5} size={14} anchor="middle" tone={tone} delay={delay + 0.1}>
        {text}
      </Hand>
    </g>
  );
}
