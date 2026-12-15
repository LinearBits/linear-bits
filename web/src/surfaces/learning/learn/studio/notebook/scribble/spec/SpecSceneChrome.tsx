import { Box, Hand, Hatch, Wash, type InkTone } from '../ScribbleDoodles';
import { roughRoundRect } from '../scribbleInk';
import type { SpecBoardChip, SpecCell, SpecSay, SpecTone } from './scribbleSpec';

const ESTIMATE = 0.56;
export const textWidth = (text: string, size: number) => text.length * size * ESTIMATE;

/** Values for every row at `frame`: the latest frame at or before it that set them. */
export function valuesAt<F extends { values?: SpecCell[][] }>(
  base: SpecCell[][],
  frames: readonly F[],
  frame: number,
): SpecCell[][] {
  let current = base;
  for (let i = 0; i <= frame && i < frames.length; i += 1) {
    const next = frames[i]!.values;
    if (next) current = next;
  }
  return current;
}

export function cellSize(value: SpecCell, box: number) {
  const text = String(value);
  const base = Math.min(box * 0.5, 28);
  return text.length >= 3 ? base * 0.72 : text.length === 2 ? base * 0.86 : base;
}

export function Headline({ text, tone }: { text?: string | undefined; tone: SpecTone }) {
  if (!text) return null;
  return (
    <Hand x={24} y={40} size={21} tone={tone} rotate={-1}>
      {text}
    </Hand>
  );
}

export function Board({
  chips,
  y,
  delay,
}: {
  chips?: SpecBoardChip[] | undefined;
  y: number;
  delay: number;
}) {
  if (!chips?.length) return null;
  const size = 15;
  const widths = chips.map((chip) => textWidth(`${chip.label}: ${chip.value}`, size) + 26);
  const gap = 14;
  const total = widths.reduce((sum, w) => sum + w, 0) + gap * (chips.length - 1);
  let x = (640 - total) / 2;
  return (
    <g>
      {chips.map((chip, index) => {
        const w = widths[index]!;
        const left = x;
        x += w + gap;
        const tone: InkTone = chip.tone ?? 'ink';
        return (
          <g key={`${chip.label}-${index}`}>
            <Wash d={roughRoundRect(left, y - 18, w, 28, 10)} tone="card" delay={delay} />
            {chip.tone ? (
              <Hatch
                x={left + 4}
                y={y - 14}
                w={w - 8}
                h={20}
                tone={chip.tone}
                gap={7}
                opacity={0.18}
                delay={delay}
              />
            ) : null}
            <Box
              x={left}
              y={y - 18}
              w={w}
              h={28}
              radius={10}
              width={1.8}
              tone={tone}
              delay={delay}
            />
            <Hand x={left + 13} y={y + 2} size={size} delay={delay + 0.1}>
              <tspan style={{ fill: 'var(--sx-faint-text)' }}>{chip.label}: </tspan>
              <tspan style={{ fill: `var(--sx-${tone}-text, var(--sx-${tone}))` }}>
                {chip.value}
              </tspan>
            </Hand>
          </g>
        );
      })}
    </g>
  );
}

export function Say({ say, y, delay }: { say?: SpecSay | undefined; y: number; delay: number }) {
  if (!say) return null;
  return (
    <Hand x={320} y={y} size={17} anchor="middle" tone={say.tone ?? 'ink'} delay={delay}>
      {say.text}
    </Hand>
  );
}

export function Footer({ text, delay }: { text?: string | undefined; delay: number }) {
  if (!text) return null;
  return (
    <Hand x={320} y={420} size={18} anchor="middle" delay={delay}>
      {text}
    </Hand>
  );
}

export interface FrameProps {
  frame: number;
  tone: SpecTone;
  /** True until the learner moves off the first frame: base strokes stagger in. */
  intro: boolean;
  label: string;
}

/**
 * Which item a strip serves next: a stack its top (the last item), a queue,
 * heap or to-do list its front; any other list (memo, path, notebook…) none.
 */
function servedIndex(label: string, count: number): number {
  if (/stack/i.test(label)) return count - 1;
  if (/queue|heap|to.?do/i.test(label)) return 0;
  return -1;
}

export function Strip({
  label,
  items,
  y = 346,
  delay,
}: {
  label: string;
  items: string[];
  y?: number;
  delay: number;
}) {
  const labelW = textWidth(`${label}:`, 16) + 12;
  const box = 36;
  const gap = 6;
  const left = 40 + labelW;
  const served = servedIndex(label, items.length);
  return (
    <g>
      <Hand x={40} y={y + 23} size={16} tone="faint" delay={delay}>
        {label}:
      </Hand>
      {items.length === 0 ? (
        <Hand x={left} y={y + 23} size={15} tone="faint" delay={delay + 0.1}>
          (empty)
        </Hand>
      ) : null}
      {items.map((item, i) => {
        const x = left + i * (box + gap);
        return (
          <g key={`${item}-${i}`}>
            {i === served ? (
              <Hatch
                x={x + 3}
                y={y + 3}
                w={box - 6}
                h={box - 8}
                tone="yellow"
                gap={6}
                opacity={0.45}
                delay={delay}
              />
            ) : null}
            <Box x={x} y={y} w={box} h={box - 2} radius={6} width={1.8} delay={delay + i * 0.05} />
            <Hand
              x={x + box / 2}
              y={y + 23}
              size={item.length > 2 ? 12 : 16}
              anchor="middle"
              delay={delay + 0.1 + i * 0.05}
            >
              {item}
            </Hand>
          </g>
        );
      })}
    </g>
  );
}
