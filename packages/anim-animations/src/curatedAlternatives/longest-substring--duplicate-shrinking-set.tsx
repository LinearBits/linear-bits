import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import { ArrayRow, type ArrayPointer } from '@linear-anim/runtime';
import {
  VizStatRow,
  VizEmpty,
  VizInspector,
  VizStage,
  RailGroup,
  RailStat,
  RailResult,
} from '@linear-anim/runtime';
import type { LSInput } from '../longest-substring';
import type { AlternativeSimulator } from '../imported/simulators/types';

type Phase = 'init' | 'clash' | 'drop' | 'add' | 'best' | 'done';

interface ShrinkState {
  chars: string[];
  left: number;
  /** Index of the incoming character; -1 before the scan starts. */
  right: number;
  /** Characters in the set, in window order (s[left..] up to the last added one). */
  set: string[];
  /** Index just deleted from the set (the clash cell is `right`). */
  dropped: number | null;
  /** Total single-step deletions so far: the extra work this method does. */
  drops: number;
  best: number;
  bestLeft: number;
  bestRight: number;
  phase: Phase;
}

const setText = (set: readonly string[]) => (set.length ? `{${set.join(', ')}}` : '{}');

function record({ s }: LSInput): Frame<ShrinkState>[] {
  const chars = s.split('');
  const window = new Set<string>();
  let left = 0;
  let best = 0;
  let bestLeft = 0;
  let bestRight = -1;
  let drops = 0;
  const { emit, frames } = createPrepRecorder<ShrinkState>(() => ({
    chars,
    left,
    right: -1,
    set: [],
    dropped: null,
    drops,
    best,
    bestLeft,
    bestRight,
    phase: 'init',
  }));
  const snapshot = (right: number, phase: Phase, dropped: number | null = null) => ({
    left,
    right,
    set: [...window],
    dropped,
    drops,
    best,
    bestLeft,
    bestRight,
    phase,
  });

  emit(
    'INIT',
    chars.length ? `"${s}"` : '""',
    `Keep the window's characters in a set. Move right one character at a time; while the incoming character is already in the set, delete s[left] and step left forward by one.`,
  );

  for (let right = 0; right < chars.length; right++) {
    const c = chars[right]!;
    if (window.has(c)) {
      emit(
        'CLASH',
        `'${c}' repeats`,
        `'${c}' is already in the set ${setText([...window])}, so the window must shrink from the left until that earlier '${c}' is gone.`,
        snapshot(right, 'clash'),
      );
      while (window.has(c)) {
        const gone = chars[left]!;
        window.delete(gone);
        const from = left;
        left++;
        drops++;
        emit(
          'DROP',
          `drop '${gone}'`,
          gone === c
            ? `Delete s[${from}] = '${gone}' and move left to ${left}. That was the earlier '${c}', so the clash is gone.`
            : `Delete s[${from}] = '${gone}' and move left to ${left}. '${c}' is still in the set, so keep shrinking.`,
          snapshot(right, 'drop', from),
        );
      }
    }
    window.add(c);
    const length = right - left + 1;
    const span = `"${chars.slice(left, right + 1).join('')}" [${left}, ${right}]`;
    if (length > best) {
      emit(
        'ADD',
        `add '${c}'`,
        `Add '${c}' to the set. Window ${span} has length ${length}, longer than best ${best}.`,
        snapshot(right, 'add'),
      );
      best = length;
      bestLeft = left;
      bestRight = right;
      emit(
        'BEST',
        `len ${best}`,
        `best = ${best}: the longest window so far is ${span}.`,
        snapshot(right, 'best'),
      );
    } else {
      emit(
        'ADD',
        `add '${c}'`,
        `Add '${c}' to the set. Window ${span} has length ${length}, not longer than best ${best}.`,
        snapshot(right, 'add'),
      );
    }
  }

  emit(
    'DONE',
    `len ${best}`,
    chars.length === 0
      ? 'The string is empty, so the loop never runs and best stays 0.'
      : `Scan complete after ${drops} single-step deletion${drops === 1 ? '' : 's'}. The longest substring without a repeat has length ${best}: "${chars.slice(bestLeft, bestRight + 1).join('')}".`,
    snapshot(chars.length - 1, 'done'),
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<ShrinkState>) {
  const s = frame.state;
  const done = s.phase === 'done';
  // The set holds s[left..right-1] while shrinking, s[left..right] once right is added.
  const added = s.phase === 'add' || s.phase === 'best' || done;
  const setEnd = added ? s.right : s.right - 1;
  const windowRange: [number, number] | null = done
    ? null
    : setEnd >= s.left && setEnd >= 0
      ? [s.left, setEnd]
      : null;
  const pointers: ArrayPointer[] = [];
  if (!done && s.right >= 0 && s.left < s.chars.length) {
    pointers.push({ i: s.left, label: 'L', tone: 'accent', place: 'below' });
  }
  if (!done && s.right >= 0) pointers.push({ i: s.right, label: 'R', tone: 'bad', place: 'below' });
  const tone = (i: number) => {
    if (done) return i >= s.bestLeft && i <= s.bestRight ? 'match' : '';
    if (s.phase === 'best' && i >= s.bestLeft && i <= s.bestRight) return 'match';
    if ((s.phase === 'clash' || s.phase === 'drop') && i === s.right) return 'bad';
    if (s.dropped !== null && i <= s.dropped) return i === s.dropped ? 'bad' : 'dead';
    if (i < s.left) return 'dead';
    return '';
  };
  const length = setEnd >= s.left ? setEnd - s.left + 1 : 0;
  return (
    <VizStage
      rail={
        <>
          <RailGroup label="set">
            <RailStat k="chars" v={setText(s.set)} tone="accent" />
            <RailStat k="len" v={done ? s.best : length} />
            <RailStat k="deletes" v={s.drops} />
          </RailGroup>
          <RailResult label="best" value={s.best} tone={done ? 'good' : 'accent'} />
        </>
      }
    >
      <ArrayRow values={s.chars} windowRange={windowRange} cellTone={tone} pointers={pointers} />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<ShrinkState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="left / right" v={s.right < 0 ? '—' : `${s.left} / ${s.right}`} />
      <VizStatRow k="set" v={setText(s.set)} />
      <VizStatRow k="deletions" v={s.drops} />
      <VizStatRow k="best" v={s.best} />
      <VizStatRow
        k="best bounds"
        v={s.bestRight >= s.bestLeft ? `[${s.bestLeft}, ${s.bestRight}]` : '—'}
      />
    </VizInspector>
  );
}

export const manifestId = 'longest-substring';
export const approachId = 'duplicate-shrinking-set';

export const simulator: AlternativeSimulator = {
  time: 'O(n)',
  space: 'O(min(n, alphabet))',
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const best = (frames[frames.length - 1]?.state as ShrinkState | undefined)?.best ?? 0;
    return { ok: true, label: `len ${best}` };
  },
};
