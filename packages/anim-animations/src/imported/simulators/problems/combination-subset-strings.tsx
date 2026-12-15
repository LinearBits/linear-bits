import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { cn } from '@linear-anim/runtime';
import {
  VizStage,
  RailGroup,
  RailStat,
  RailResult,
  RailStack,
  VizStatRow,
  VizInspector,
  VizEmpty,
  vizText,
  CharCell,
} from '@linear-anim/runtime';

interface CSSInput {
  chars: string;
  k: number;
}

interface CSSState {
  chars: string;
  k: number;
  path: string; // current partial string
  active: string | null; // char just placed/considered
  results: string[];
  done: boolean;
}

function record({ chars, k }: CSSInput): Frame<CSSState>[] {
  const charset = [...chars];
  let path = '';
  const results: string[] = [];

  const { emit, frames } = createRecorder<CSSState>(() => ({
    chars: chars,
    k: k,
    path: path,
    active: null,
    results: results.slice(),
    done: false,
  }));

  emit(
    'INIT',
    `"${chars}", k=${k}`,
    'Append any charset letter, including one already used. Record the path at length k, then drop the last letter.',
    { active: null },
  );

  const backtrack = () => {
    if (path.length === k) {
      results.push(path);
      emit(
        'RECORD',
        `+${path}`,
        `Path reached length ${k} — record the string "${path}" (${results.length} so far).`,
        { active: null },
        'good',
      );
      return;
    }
    charset.forEach((ch, i) => {
      path += ch;
      emit(
        'CHOOSE',
        `append ${ch}`,
        `Append '${ch}' at position ${path.length} → "${path}". Recurse to fill the rest.`,
        { active: ch },
      );
      backtrack();
      path = path.slice(0, -1);
      const next = charset[i + 1];
      emit(
        'BACKTRACK',
        `drop ${ch}`,
        next !== undefined
          ? `Backtrack: remove the trailing '${ch}' → "${path}" and try '${next}' in position ${path.length + 1} next.`
          : `Backtrack: remove the trailing '${ch}' → "${path}" — every character has now been tried in position ${path.length + 1}, so this call returns.`,
        { active: ch },
      );
    });
  };

  backtrack();
  emit(
    'DONE',
    `${results.length} strings`,
    `All branches explored — ${results.length} length-${k} strings over {${charset.join(', ')}}.`,
    { active: null, done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<CSSState>) {
  const s = frame.state;
  const slots = Array.from({ length: s.k }, (_, i) => s.path[i] ?? '·');
  const rail = (
    <>
      <RailStack label="results" items={s.results} />
      <RailGroup label="state">
        <RailStat k="path" v={s.path || '∅'} tone="accent" />
        <RailStat k="found" v={s.results.length} />
      </RailGroup>
      {s.done && <RailResult label="total" value={s.results.length} tone="good" />}
    </>
  );
  return (
    <VizStage rail={rail}>
      <div className={cn(vizText.sm, 'text-ink3')}>
        charset = <span className="font-mono text-ink">{[...s.chars].join(' ')}</span> · length k ={' '}
        {s.k}
      </div>
      <div className={cn('mt-3', vizText.sm, 'text-ink3')}>partial string</div>
      <div className="mt-1 flex gap-1">
        {slots.map((c, i) => (
          <CharCell
            key={i}
            active={i === s.path.length - 1 && !!s.active}
            className={cn(c === '·' ? 'text-ink3' : '')}
          >
            {c}
          </CharCell>
        ))}
      </div>
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<CSSState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="charset" v={s.chars} />
      <VizStatRow k="k" v={s.k} />
      <VizStatRow k="path" v={s.path || '∅'} />
      <VizStatRow k="found" v={s.results.length} />
      <VizStatRow k="target s^k" v={[...s.chars].length ** s.k} />
    </VizInspector>
  );
}

export const manifestId = 'imp-28-combination-of-subset-strings';
export const title = 'Combination of Subset Strings';

export const simulator: ProblemSimulator = {
  inputs: [
    {
      id: 'ab2',
      label: '"ab", k=2',
      value: { chars: 'ab', k: 2 },
      hint: '2² = 4 strings: aa, ab, ba, bb — letters may repeat, and ab and ba are different strings.',
    },
    {
      id: 'abc2',
      label: '"abc", k=2',
      value: { chars: 'abc', k: 2 },
      hint: '3² = 9 strings: aa, ab, ac, ba, bb, bc, ca, cb, cc (any order).',
    },
  ] satisfies SampleInput<CSSInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as CSSState | undefined;
    return { ok: true, label: `${s ? s.results.length : 0} strings` };
  },
};
