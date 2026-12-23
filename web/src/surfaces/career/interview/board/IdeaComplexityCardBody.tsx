/**
 * Big-O analyzer card — two candidate solutions side by side (name, time and space class), and what input size N allows.
 * Each solution says whether it fits ~10⁸ operations at the card's N.
 */
import { memo } from 'react';
import { ActivityIcon, ChartLineIcon } from 'lucide-react';
import { AlgoFar, AlgoInput, AlgoSelect, commitMeta, readJsonObjectSafe } from './ideaAlgorithmKit';
import type { IdeaNote } from './ideaBoardDocument';
import type { IdeaNodeBodyProps, IdeaNodeKindModule } from './ideaNodeTypes';
import { SettingsRow, SettingsSelect, SettingsText } from './IdeaSettingsControls';

interface ComplexityOption {
  label: string;
  time: string;
  space: string;
  bottleneck: string;
}

type SolutionKey = 'solA' | 'solB';

/** Growth classes in order, with an operation count at N (Infinity past doubles). */
const BIG_O: readonly { value: string; ops: (n: number) => number }[] = [
  { value: 'O(1)', ops: () => 1 },
  { value: 'O(log N)', ops: (n) => Math.log2(Math.max(2, n)) },
  { value: 'O(√N)', ops: (n) => Math.sqrt(n) },
  { value: 'O(N)', ops: (n) => n },
  { value: 'O(N log N)', ops: (n) => n * Math.log2(Math.max(2, n)) },
  { value: 'O(N²)', ops: (n) => n ** 2 },
  { value: 'O(N³)', ops: (n) => n ** 3 },
  { value: 'O(2ᴺ)', ops: (n) => 2 ** n },
  { value: 'O(N · 2ᴺ)', ops: (n) => n * 2 ** n },
  {
    value: 'O(N!)',
    ops: (n) => {
      let total = 1;
      for (let i = 2; i <= n && total < Infinity; i++) total *= i;
      return total;
    },
  },
];

/** ~10⁸ simple operations run in about a second. */
const BUDGET = 1e8;

const DEFAULT_SOL_A: ComplexityOption = {
  label: 'Brute Force',
  time: 'O(N²)',
  space: 'O(1)',
  bottleneck: 'Nested loops checking all pairs',
};

const DEFAULT_SOL_B: ComplexityOption = {
  label: 'Optimal (Sort + 2P)',
  time: 'O(N log N)',
  space: 'O(log N)',
  bottleneck: 'Initial quicksort, then linear scans',
};

const COMPLEXITY_PRESETS: {
  id: string;
  name: string;
  solA: ComplexityOption;
  solB: ComplexityOption;
  n: string;
}[] = [
  {
    id: 'pairs',
    name: 'Pairs / 2Sum',
    solA: DEFAULT_SOL_A,
    solB: {
      label: 'Hash Map',
      time: 'O(N)',
      space: 'O(N)',
      bottleneck: 'Single pass complement lookup',
    },
    n: '100000',
  },
  {
    id: 'subsets',
    name: 'Subsets / DP',
    solA: {
      label: 'Recursive Backtrack',
      time: 'O(2ᴺ)',
      space: 'O(N)',
      bottleneck: 'Exponential call tree duplicates',
    },
    solB: {
      label: 'Memoized DP',
      time: 'O(N · W)',
      space: 'O(W)',
      bottleneck: 'Subproblem overlap caching',
    },
    n: '25',
  },
  {
    id: 'graph',
    name: 'Graph Traversal',
    solA: {
      label: 'Adjacency Matrix',
      time: 'O(V²)',
      space: 'O(V²)',
      bottleneck: 'Dense V² matrix scan',
    },
    solB: {
      label: 'Adjacency List',
      time: 'O(V + E)',
      space: 'O(V + E)',
      bottleneck: 'Visits active edges only',
    },
    n: '5000',
  },
];

const isSolution = (value: unknown): value is ComplexityOption => {
  if (!value || typeof value !== 'object') return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.label === 'string' &&
    typeof item.time === 'string' &&
    typeof item.space === 'string' &&
    // Rendered as text: anything but a string (or nothing) would crash the card.
    (item.bottleneck === undefined || typeof item.bottleneck === 'string')
  );
};

function readSolution(note: IdeaNote, key: SolutionKey): ComplexityOption {
  const fallback = key === 'solA' ? DEFAULT_SOL_A : DEFAULT_SOL_B;
  const legacy = readJsonObjectSafe<ComplexityOption>(note.meta[key], fallback, (parsed, fb) => {
    if (!isSolution(parsed)) return fb;
    return {
      label: parsed.label.trim().slice(0, 60) || fb.label,
      time: parsed.time.trim().slice(0, 30) || fb.time,
      space: parsed.space.trim().slice(0, 30) || fb.space,
      bottleneck: (parsed.bottleneck ?? '').slice(0, 240),
    };
  });

  const rawLabel = note.meta[`${key}_label`];
  const label =
    typeof rawLabel === 'string' && rawLabel.trim() ? rawLabel.trim().slice(0, 60) : legacy.label;

  const rawTime = note.meta[`${key}_time`];
  const time =
    typeof rawTime === 'string' && rawTime.trim() ? rawTime.trim().slice(0, 30) : legacy.time;

  const rawSpace = note.meta[`${key}_space`];
  const space =
    typeof rawSpace === 'string' && rawSpace.trim() ? rawSpace.trim().slice(0, 30) : legacy.space;

  const rawBtn = note.meta[`${key}_btn`];
  const bottleneck = typeof rawBtn === 'string' ? rawBtn.slice(0, 240) : (legacy.bottleneck ?? '');

  return { label, time, space, bottleneck };
}

function readInputN(note: IdeaNote): string {
  return typeof note.meta.inputN === 'string' ? note.meta.inputN : '100000';
}

/** "10^5", "2*10^5", "1e5", "100,000" → a number; null when unreadable. */
export function parseInputN(text: string): number | null {
  const clean = text.replace(/[\s,_]/g, '').replace(/[x×]/g, '*');
  const power = /^(\d+(?:\.\d+)?\*)?(\d+(?:\.\d+)?)\^(\d+(?:\.\d+)?)$/.exec(clean);
  const n = power
    ? (power[1] ? parseFloat(power[1]) : 1) * parseFloat(power[2]!) ** parseFloat(power[3]!)
    : Number(clean);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** Fits / tight / too slow for one time class at N; null for a class we cannot price. */
export function fitAt(time: string, n: number | null): 'good' | 'warn' | 'bad' | null {
  const growth = BIG_O.find((item) => item.value === time);
  if (!growth || n === null) return null;
  const ops = growth.ops(n);
  return ops <= BUDGET ? 'good' : ops <= BUDGET * 10 ? 'warn' : 'bad';
}

const FIT_LABEL = { good: 'Fits', warn: 'Tight', bad: 'Too slow' } as const;

/** Every pair of the classes above has crossed by N = 16, well inside this scan. */
const CROSSOVER_SCAN = 128;

/**
 * The whole N (up to the card's N) from which one solution stays cheaper, when
 * the other was cheaper just below it; null when one is never the slower, or
 * either class cannot be priced.
 */
export function crossoverAt(
  timeA: string,
  timeB: string,
  n: number | null,
): { n: number; cheaper: SolutionKey } | null {
  const a = BIG_O.find((item) => item.value === timeA);
  const b = BIG_O.find((item) => item.value === timeB);
  if (!a || !b || n === null) return null;
  const last = Math.min(Math.floor(n), CROSSOVER_SCAN);
  if (last < 3) return null;
  const order = (at: number) => Math.sign(a.ops(at) - b.ops(at));
  const end = order(last);
  if (!end) return null;
  // The last N where the other one was strictly cheaper: they cross just after
  // it. N = 1 costs every class about one step, so it never counts.
  for (let at = last - 1; at >= 2; at--) {
    if (order(at) === -end) return { n: at + 1, cheaper: end < 0 ? 'solA' : 'solB' };
  }
  return null;
}

function adviceFor(n: number): { allowed: string; desc: string; tone: 'good' | 'warn' | 'bad' } {
  if (n <= 12)
    return {
      allowed: 'O(N!) or O(2ᴺ)',
      desc: 'Permutations or brute-force subsets pass.',
      tone: 'good',
    };
  if (n <= 25)
    return {
      allowed: 'O(2ᴺ) or O(N · 2ᴺ)',
      desc: 'Bitmask DP, backtracking or subset enumeration.',
      tone: 'good',
    };
  if (n <= 500)
    return {
      allowed: 'O(N³)',
      desc: 'Floyd-Warshall, three nested loops or interval DP.',
      tone: 'good',
    };
  if (n <= 5000)
    return { allowed: 'O(N²)', desc: 'Double loops or a dense adjacency matrix.', tone: 'good' };
  if (n <= 200_000)
    return {
      allowed: 'O(N log N)',
      desc: 'Sorting, two pointers, sliding window, heaps or a hash map.',
      tone: 'good',
    };
  if (n <= 10_000_000)
    return { allowed: 'O(N)', desc: 'One linear pass; no sorting.', tone: 'warn' };
  return {
    allowed: 'O(log N) or O(1)',
    desc: 'Binary search, math or bit tricks.',
    tone: 'bad',
  };
}

/** The class list for a picker, keeping a custom value (e.g. "O(V + E)") selectable. */
function classOptions(current: string) {
  const options = BIG_O.map((item) => ({ value: item.value, label: item.value }));
  return options.some((option) => option.value === current) || !current
    ? options
    : [{ value: current, label: `${current} (custom)` }, ...options];
}

function writeSolution(
  props: Pick<IdeaNodeBodyProps, 'board' | 'env' | 'note'>,
  key: SolutionKey,
  patch: Partial<ComplexityOption>,
) {
  const current = readSolution(props.note, key);
  const next = { ...current, ...patch };
  const metaPatch: Record<string, string | null> = {};
  if (patch.label !== undefined) metaPatch[`${key}_label`] = patch.label;
  if (patch.time !== undefined) metaPatch[`${key}_time`] = patch.time;
  if (patch.space !== undefined) metaPatch[`${key}_space`] = patch.space;
  if (patch.bottleneck !== undefined) metaPatch[`${key}_btn`] = patch.bottleneck;
  metaPatch[key] = JSON.stringify(next);
  commitMeta(props.board, props.note.id, metaPatch);
}

function applyPreset(props: Pick<IdeaNodeBodyProps, 'board' | 'note'>, id: string) {
  const preset = COMPLEXITY_PRESETS.find((item) => item.id === id);
  if (!preset) return;
  commitMeta(props.board, props.note.id, {
    solA: JSON.stringify(preset.solA),
    solB: JSON.stringify(preset.solB),
    solA_label: preset.solA.label,
    solA_time: preset.solA.time,
    solA_space: preset.solA.space,
    solA_btn: preset.solA.bottleneck,
    solB_label: preset.solB.label,
    solB_time: preset.solB.time,
    solB_space: preset.solB.space,
    solB_btn: preset.solB.bottleneck,
    inputN: preset.n,
  });
}

function SolutionPanel({
  props,
  which,
  n,
}: {
  props: IdeaNodeBodyProps;
  which: SolutionKey;
  n: number | null;
}) {
  const { note, board } = props;
  const solution = readSolution(note, which);
  const fit = fitAt(solution.time, n);
  const name = which === 'solA' ? 'Solution A' : 'Solution B';
  const editable = board.canEdit;
  return (
    <section
      className="idea-algo__panel idea-cx__sol"
      aria-label={name}
      data-fit={fit ?? undefined}
    >
      <div className="idea-algo__kicker">
        <span>{name}</span>
        {fit ? (
          <span className="idea-algo__chip" data-tone={fit}>
            {FIT_LABEL[fit]}
          </span>
        ) : null}
      </div>
      {editable ? (
        <>
          <AlgoInput
            label={`${name} name`}
            value={solution.label}
            maxLength={60}
            className="idea-cx__name"
            onCommit={(label) => writeSolution(props, which, { label: label.trim() || name })}
          />
          <div className="idea-cx__classes">
            <AlgoSelect
              label={`${name} time`}
              value={solution.time}
              options={classOptions(solution.time)}
              onChange={(time) => writeSolution(props, which, { time })}
            />
            <AlgoSelect
              label={`${name} space`}
              value={solution.space}
              options={classOptions(solution.space)}
              onChange={(space) => writeSolution(props, which, { space })}
            />
          </div>
          <AlgoInput
            label={`${name} bottleneck`}
            value={solution.bottleneck}
            placeholder="Bottleneck…"
            maxLength={120}
            onCommit={(bottleneck) => writeSolution(props, which, { bottleneck })}
          />
        </>
      ) : (
        <>
          <strong className="idea-cx__name">{solution.label}</strong>
          <dl className="idea-cx__facts">
            <dt>Time</dt>
            <dd className="idea-algo__mono">{solution.time}</dd>
            <dt>Space</dt>
            <dd className="idea-algo__mono">{solution.space}</dd>
          </dl>
          {solution.bottleneck ? <p className="idea-algo__muted">{solution.bottleneck}</p> : null}
        </>
      )}
    </section>
  );
}

const IdeaComplexityCardBody = memo(function IdeaComplexityCardBody(props: IdeaNodeBodyProps) {
  const { note, board, far } = props;
  const inputN = readInputN(note);
  const n = parseInputN(inputN);
  const a = readSolution(note, 'solA');
  const b = readSolution(note, 'solB');

  if (far) {
    return (
      <AlgoFar icon={ChartLineIcon} title={`${a.time} vs ${b.time}`} detail={`N = ${inputN}`} />
    );
  }

  const advice = n === null ? null : adviceFor(n);
  const crossover = crossoverAt(a.time, b.time, n);
  return (
    <div className="idea-algo idea-cx">
      <div className="idea-cx__grid">
        <SolutionPanel props={props} which="solA" n={n} />
        <SolutionPanel props={props} which="solB" n={n} />
      </div>
      {crossover ? (
        <p className="idea-algo__foot" role="note">
          Crossover at N = {crossover.n}: {(crossover.cheaper === 'solA' ? a : b).label} is cheaper
          from there on.
        </p>
      ) : null}

      <section className="idea-algo__panel" aria-label="Input size advisor">
        <div className="idea-algo__row">
          <ActivityIcon size={12} aria-hidden className="idea-algo__ink" />
          <span className="idea-algo__label">Input size</span>
          <span className="idea-algo__mono idea-algo__muted">N =</span>
          {board.canEdit ? (
            <AlgoInput
              label="Input size N"
              value={inputN}
              mono
              maxLength={24}
              placeholder="10^5"
              className="idea-cx__n"
              onCommit={(next) => commitMeta(board, note.id, { inputN: next.trim() })}
            />
          ) : (
            <span className="idea-algo__mono">{inputN}</span>
          )}
        </div>
        {advice ? (
          <p className="idea-cx__advice" data-tone={advice.tone} aria-live="polite">
            <strong>Target {advice.allowed}</strong> · {advice.desc}
          </p>
        ) : (
          <p className="idea-algo__muted" role="status">
            Enter N as a number, 10^5 or 2*10^5.
          </p>
        )}
      </section>
    </div>
  );
});

function IdeaComplexitySettings(props: IdeaNodeBodyProps) {
  const { note, board } = props;
  const disabled = !board.canEdit;
  return (
    <>
      <SettingsRow label="Load preset" hint="Replaces both solutions and N">
        <SettingsSelect
          label="Load preset"
          value=""
          disabled={disabled}
          options={[
            { value: '', label: 'Choose…' },
            ...COMPLEXITY_PRESETS.map((item) => ({ value: item.id, label: item.name })),
          ]}
          onChange={(id) => applyPreset(props, id)}
        />
      </SettingsRow>
      <SettingsRow label="Input size N" hint="A number, 10^5 or 2*10^5">
        <SettingsText
          label="Input size N"
          value={readInputN(note)}
          maxLength={24}
          disabled={disabled}
          onCommit={(next) => commitMeta(board, note.id, { inputN: next.trim() })}
        />
      </SettingsRow>
      {(['solA', 'solB'] as const).map((key) => {
        const solution = readSolution(note, key);
        const name = key === 'solA' ? 'Solution A' : 'Solution B';
        return (
          <div key={key}>
            <SettingsRow label={`${name} name`}>
              <SettingsText
                label={`${name} name`}
                value={solution.label}
                maxLength={60}
                disabled={disabled}
                onCommit={(label) => writeSolution(props, key, { label: label.trim() || name })}
              />
            </SettingsRow>
            <SettingsRow label={`${name} time`}>
              <SettingsSelect
                label={`${name} time`}
                value={solution.time}
                options={classOptions(solution.time)}
                disabled={disabled}
                onChange={(time) => writeSolution(props, key, { time })}
              />
            </SettingsRow>
            <SettingsRow label={`${name} space`}>
              <SettingsSelect
                label={`${name} space`}
                value={solution.space}
                options={classOptions(solution.space)}
                disabled={disabled}
                onChange={(space) => writeSolution(props, key, { space })}
              />
            </SettingsRow>
          </div>
        );
      })}
    </>
  );
}

export const COMPLEXITY_CALC_NODE: IdeaNodeKindModule = {
  kind: 'complexity-calc',
  label: 'Big-O analyzer',
  icon: ChartLineIcon,
  size: { width: 380, height: 290 },
  minSize: { width: 320, height: 240 },
  Body: IdeaComplexityCardBody,
  Settings: IdeaComplexitySettings,
  edit: 'none',
  summary: (note) => {
    const a = readSolution(note, 'solA');
    const b = readSolution(note, 'solB');
    return `Big-O: ${a.label} ${a.time} vs ${b.label} ${b.time} at N = ${readInputN(note)}`;
  },
  actions: (props) =>
    COMPLEXITY_PRESETS.map((preset) => ({
      id: `complexity-preset-${preset.id}`,
      label: `Load preset: ${preset.name}`,
      icon: ChartLineIcon,
      group: 'edit' as const,
      disabled: !props.board.canEdit,
      run: () => applyPreset(props, preset.id),
    })),
};
