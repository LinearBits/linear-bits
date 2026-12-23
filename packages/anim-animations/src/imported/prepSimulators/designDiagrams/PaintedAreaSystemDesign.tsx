import { useState } from 'react';
import type { DesignDiagramSpec } from './types';
import './painted-area-system-design.css';

const CELLS = [0, 1, 2, 3, 4, 5, 6];

function CellBand({
  label,
  active,
  overlap = [],
}: {
  label: string;
  active: number[];
  overlap?: number[];
}) {
  return (
    <div className="paint-system__band">
      <span className="paint-system__band-label">{label}</span>
      <div className="paint-system__cells">
        {CELLS.map((cell) => (
          <span
            key={cell}
            className={`paint-system__cell${active.includes(cell) ? ' is-fresh' : ''}${
              overlap.includes(cell) ? ' is-overlap' : ''
            }`}
          >
            {cell}
          </span>
        ))}
      </div>
    </div>
  );
}

function StructurePage() {
  return (
    <div className="paint-system__page paint-system__page--structure">
      <div className="paint-system__topology" aria-label="Paint interval processing topology">
        <article className="paint-system__service paint-system__service--input">
          <span className="paint-system__service-index">01</span>
          <span className="paint-system__service-kicker">Interval intake</span>
          <strong>Daily paint job</strong>
          <code>[start, end)</code>
        </article>

        <span className="paint-system__connector" aria-hidden="true">
          <i />
          normalize
        </span>

        <article className="paint-system__service paint-system__service--engine">
          <span className="paint-system__service-index">02</span>
          <span className="paint-system__service-kicker">Range engine</span>
          <strong>Walk the fresh frontier</strong>
          <span>Probe, skip, commit</span>
        </article>

        <span className="paint-system__connector" aria-hidden="true">
          <i />
          emit
        </span>

        <article className="paint-system__service paint-system__service--output">
          <span className="paint-system__service-index">03</span>
          <span className="paint-system__service-kicker">Daily ledger</span>
          <strong>New area only</strong>
          <code>answer[day]</code>
        </article>
      </div>

      <div className="paint-system__lower-grid">
        <article className="paint-system__store">
          <div className="paint-system__store-heading">
            <div>
              <span>Compressed jump index</span>
              <strong>jump[x] → past its paint</strong>
            </div>
            <span className="paint-system__store-status">in memory</span>
          </div>
          <div className="paint-system__jump-chain" aria-label="Compressed jump pointer example">
            <span>1</span>
            <i />
            <span>2</span>
            <i />
            <span className="is-open">5 · bare</span>
          </div>
          <p>Every overlap rewires the path forward, so later days leap across painted blocks.</p>
        </article>

        <article className="paint-system__coverage">
          <div className="paint-system__coverage-heading">
            <span>Coverage state</span>
            <span>
              <i /> fresh contribution
            </span>
          </div>
          <CellBand label="day 1 · [1,4)" active={[1, 2, 3]} />
          <CellBand label="day 2 · [2,5)" active={[4]} overlap={[2, 3]} />
          <div className="paint-system__result-row">
            <span>daily output</span>
            <strong>[3, 1]</strong>
          </div>
        </article>
      </div>
    </div>
  );
}

const TRACE_STEPS = [
  { index: '01', label: 'Receive interval', value: '[2, 5)', tone: 'quiet' },
  {
    index: '02',
    label: 'Hop x = 2, then x = 3',
    value: 'jump[2], jump[3] → 5 · x = 4',
    tone: 'skip',
  },
  { index: '03', label: 'Paint x = 4', value: 'jump[4] = 5 · +1', tone: 'fresh' },
  { index: '04', label: 'Stop at boundary', value: 'x = 5 · emit 1', tone: 'done' },
];

function OperationsPage() {
  return (
    <div className="paint-system__page paint-system__page--operations">
      <div className="paint-system__trace-hero">
        <div>
          <span className="paint-system__eyebrow">Request trace · day 2</span>
          <h3>Skip the overlap. Paint the frontier.</h3>
          <p>
            Cells 2 and 3 are hopped over, never recounted, and both now point at 5, so a later day
            crosses them in one hop.
          </p>
        </div>
        <div className="paint-system__trace-result">
          <span>new area</span>
          <strong>+1</strong>
        </div>
      </div>

      <div className="paint-system__trace">
        {TRACE_STEPS.map((step) => (
          <article key={step.index} className={`paint-system__trace-step is-${step.tone}`}>
            <span>{step.index}</span>
            <div>
              <strong>{step.label}</strong>
              <code>{step.value}</code>
            </div>
          </article>
        ))}
      </div>

      <div className="paint-system__trace-rail">
        <span className="is-painted">2</span>
        <i className="is-skip">
          <b>hops via 3</b>
        </i>
        <span className="is-painted">4</span>
        <i />
        <span className="is-boundary">5</span>
      </div>
    </div>
  );
}

function ComplexityPage() {
  return (
    <div className="paint-system__page paint-system__page--complexity">
      <div className="paint-system__metric-grid">
        <article className="paint-system__metric is-primary">
          <span>Fresh work</span>
          <strong>once per cell</strong>
          <p>A coordinate contributes to the answer only on its first visit.</p>
        </article>
        <article className="paint-system__metric">
          <span>Skip work</span>
          <strong>O((n + C) log C) total</strong>
          <p>
            Each hop repoints its cell to the day’s end, so later days cross that block in one hop.
          </p>
        </article>
        <article className="paint-system__metric">
          <span>Memory</span>
          <strong>O(max endpoint)</strong>
          <p>One jump slot for each coordinate in the covered range.</p>
        </article>
      </div>

      <div className="paint-system__invariant-grid">
        <article>
          <span className="paint-system__eyebrow">Core invariant</span>
          <h3>Pointers only move right.</h3>
          <p>Once a cell is painted, its jump never leads back into earlier work.</p>
          <div className="paint-system__direction">
            <span>start</span>
            <i />
            <i />
            <i />
            <strong>frontier</strong>
          </div>
        </article>
        <article className="paint-system__comparison">
          <div>
            <span>Naive overlap scan</span>
            <i style={{ width: '92%' }} />
          </div>
          <div>
            <span>Compressed frontier</span>
            <i className="is-good" style={{ width: '28%' }} />
          </div>
          <small>relative repeated work after the first paint pass</small>
        </article>
      </div>
    </div>
  );
}

export function PaintedAreaSystemDesign({ spec }: { spec: DesignDiagramSpec }) {
  const [pageIndex, setPageIndex] = useState(0);
  const safeIndex = Math.min(pageIndex, Math.max(0, spec.pages.length - 1));

  return (
    <section className="paint-system" aria-label={`${spec.title ?? 'Painted area'} system design`}>
      <header className="paint-system__header">
        <div>
          <span className="paint-system__eyebrow">Jump-array range processor</span>
          <h2>Fresh paint, counted once.</h2>
        </div>
        <div className="paint-system__health">
          <i />
          compressed frontier
        </div>
      </header>

      <div className="paint-system__body">
        {safeIndex === 0 ? <StructurePage /> : null}
        {safeIndex === 1 ? <OperationsPage /> : null}
        {safeIndex === 2 ? <ComplexityPage /> : null}
      </div>

      <div className="paint-system__tabs" role="tablist" aria-label="Diagram variants">
        {spec.pages.map((page, index) => (
          <button
            tabIndex={0}
            key={page.tab}
            type="button"
            role="tab"
            aria-selected={safeIndex === index}
            onClick={() => setPageIndex(index)}
          >
            <span>0{index + 1}</span>
            {page.tab}
          </button>
        ))}
      </div>
    </section>
  );
}
