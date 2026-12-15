import { memo, useId, useMemo, useState, type CSSProperties } from 'react';
import { presentBriefEquation } from '@/content/problemBriefStructure';
import { cn } from '@/lib/utils/cn';

export type LowestSetBitSample = {
  id: string;
  x: number;
};

/** Compact demos of isolating the lowest set bit via `x & -x`. */
const LOWEST_SET_BIT_SAMPLES: readonly LowestSetBitSample[] = [
  { id: '6', x: 6 },
  { id: '12', x: 12 },
  { id: '40', x: 40 },
];

const BIT_WIDTH = 8;

function stopPaneEvent(event: { stopPropagation: () => void }) {
  event.stopPropagation();
}

/** Lowest set bit: two's-complement identity `x & -x`. */
export function lowestSetBit(x: number): number {
  return x & -x;
}

/** Bit index of the lowest set bit (0 = LSB), or -1 when x is 0. */
export function lowestSetBitIndex(x: number): number {
  const bit = lowestSetBit(x);
  if (bit === 0) return -1;
  return Math.log2(bit);
}

/** MSB→LSB bit cells for a fixed-width rail. */
export function bitCells(value: number, width = BIT_WIDTH): readonly number[] {
  const cells: number[] = [];
  for (let i = width - 1; i >= 0; i -= 1) {
    cells.push((value >> i) & 1);
  }
  return cells;
}

function normalizeKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+/, '')
    .replace(/-+$/, '');
}

/** Show the guide for XOR / bit-math pattern problems. */
export function showLowestSetBitGuide(
  pattern: string | undefined,
  tags: readonly string[] = [],
): boolean {
  const keys = [pattern, ...tags]
    .filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
    .map(normalizeKey);
  const joined = keys.join(' ');
  return (
    keys.some(
      (key) =>
        key.includes('xor') ||
        key.includes('bit') ||
        key === 'math' ||
        key.startsWith('math-') ||
        key.includes('number-theory'),
    ) ||
    (joined.includes('xor') && joined.includes('math'))
  );
}

function BitRail({
  value,
  pivotIndex,
  mode,
  animKey,
}: {
  value: number;
  pivotIndex: number;
  mode: 'source' | 'result';
  animKey: string;
}) {
  const cells = bitCells(value);
  const pivotFromMsb = pivotIndex < 0 ? -1 : BIT_WIDTH - 1 - pivotIndex;

  return (
    <ol
      className={cn('lowest-bit-rail', `lowest-bit-rail--${mode}`)}
      aria-label={mode === 'source' ? `bits of ${value}` : `isolated bits ${value}`}
      data-anim={animKey}
    >
      {cells.map((bit, index) => {
        const isPivot = index === pivotFromMsb;
        const state =
          mode === 'result'
            ? isPivot
              ? 'keep'
              : 'clear'
            : isPivot
              ? 'pivot'
              : bit === 1
                ? 'on'
                : 'off';
        return (
          <li
            key={`${animKey}-${index}`}
            className={cn('lowest-bit-cell', `lowest-bit-cell--${state}`)}
            style={{ '--bit-i': String(index) } as CSSProperties}
            data-bit={String(bit)}
            aria-label={
              isPivot
                ? `bit ${BIT_WIDTH - 1 - index} kept`
                : `bit ${BIT_WIDTH - 1 - index} is ${bit}`
            }
          >
            <span className="lowest-bit-cell__digit">{bit}</span>
            {isPivot ? <span className="lowest-bit-cell__mark" aria-hidden /> : null}
          </li>
        );
      })}
    </ol>
  );
}

function SampleChips({
  samples,
  selectedId,
  name,
  onSelect,
}: {
  samples: readonly LowestSetBitSample[];
  selectedId: string;
  name: string;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="lowest-bit-chips nodrag nopan" role="radiogroup" aria-label="x samples">
      {samples.map((sample) => {
        const selected = sample.id === selectedId;
        return (
          <label
            key={sample.id}
            className={cn('lowest-bit-chip nodrag nopan', selected && 'is-on')}
          >
            <input
              type="radio"
              name={name}
              className="nodrag nopan"
              checked={selected}
              onChange={() => onSelect(sample.id)}
              onPointerDown={stopPaneEvent}
              onMouseDown={stopPaneEvent}
            />
            <span>{sample.x}</span>
          </label>
        );
      })}
    </div>
  );
}

function FormulaBridge({ label }: { label: string }) {
  return (
    <div className="lowest-bit-bridge" aria-hidden>
      <svg className="lowest-bit-bridge__edge" viewBox="0 0 72 36" preserveAspectRatio="none">
        <path className="lowest-bit-bridge__path" d="M 2 18 C 22 18, 50 18, 64 18" fill="none" />
        <path className="lowest-bit-bridge__tip" d="M 70 18 L 61 13.2 L 61 22.8 Z" />
      </svg>
      <code className="lowest-bit-bridge__formula">{label}</code>
    </div>
  );
}

/** Two-node nested canvas: x → x & −x, with a bit-isolation rail. */
export const LowestSetBitIoCanvas = memo(function LowestSetBitIoCanvas({
  samples = LOWEST_SET_BIT_SAMPLES,
  className,
}: {
  samples?: readonly LowestSetBitSample[];
  className?: string;
}) {
  const radioName = useId();
  const [selectedId, setSelectedId] = useState(samples[0]?.id ?? '6');
  const sample = samples.find((entry) => entry.id === selectedId) ?? samples[0];
  const formula = presentBriefEquation('x&-x');

  const model = useMemo(() => {
    if (!sample) return null;
    const negX = -sample.x;
    const out = lowestSetBit(sample.x);
    return {
      x: sample.x,
      negX,
      out,
      pivot: lowestSetBitIndex(sample.x),
      animKey: `${sample.id}:${sample.x}`,
    };
  }, [sample]);

  if (!sample || !model || samples.length === 0) return null;

  return (
    <aside
      className={cn('lowest-bit-io nodrag nowheel nopan', className)}
      aria-label="Lowest set bit x and −x"
      onPointerDown={stopPaneEvent}
      onMouseDown={stopPaneEvent}
      onClick={stopPaneEvent}
    >
      <div
        className="lowest-bit-io__stage"
        role="group"
        aria-label="Lowest set bit nested canvas"
        data-x={String(model.x)}
        data-neg-x={String(model.negX)}
        data-out={String(model.out)}
      >
        <article className="lowest-bit-node lowest-bit-node--in" data-io-kind="input">
          <div className="lowest-bit-node__stack">
            <header className="lowest-bit-node__head">
              <span className="lowest-bit-node__label">x</span>
              <strong className="lowest-bit-node__value" key={`in-${model.animKey}`}>
                {model.x}
              </strong>
            </header>
            <BitRail
              value={model.x}
              pivotIndex={model.pivot}
              mode="source"
              animKey={`x-${model.animKey}`}
            />
          </div>
          <div className="lowest-bit-node__stack">
            <header className="lowest-bit-node__head">
              <span className="lowest-bit-node__label">−x</span>
              <strong className="lowest-bit-node__value" key={`neg-${model.animKey}`}>
                {model.negX}
              </strong>
            </header>
            <BitRail
              value={model.negX}
              pivotIndex={model.pivot}
              mode="source"
              animKey={`neg-${model.animKey}`}
            />
          </div>
          <SampleChips
            samples={samples}
            selectedId={sample.id}
            name={radioName}
            onSelect={setSelectedId}
          />
        </article>

        <FormulaBridge label={formula} />

        <article className="lowest-bit-node lowest-bit-node--out" data-io-kind="output">
          <header className="lowest-bit-node__head">
            <span className="lowest-bit-node__label">lowest bit</span>
            <strong className="lowest-bit-node__value" key={`out-${model.animKey}`}>
              {model.out}
            </strong>
          </header>
          <BitRail
            value={model.out}
            pivotIndex={model.pivot}
            mode="result"
            animKey={model.animKey}
          />
          <p className="lowest-bit-node__cue">
            keep 2<sup>{Math.max(model.pivot, 0)}</sup>
          </p>
        </article>
      </div>
    </aside>
  );
});
