import {
  definePlugin,
  type Frame,
  type InspectorProps,
  type PluginViewProps,
} from '@linear-anim/runtime';
import { wireTeachingStack } from '@linear-anim/runtime';
import { verdictAlwaysOk } from '@linear-anim/runtime';
import { goodCases, badCases, intro } from './cases';
import { quiz, codePieces, goSolution } from './practice';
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

export interface LSInput {
  s: string;
}

export interface LSState {
  chars: string[];
  left: number;
  right: number;
  inWindow: string;
  best: number;
  bestLeft: number;
  bestRight: number;
  done: boolean;
}

function record({ s }: LSInput): Frame<LSState>[] {
  const chars = s.split('');
  const frames: Frame<LSState>[] = [];
  const lastSeen = new Map<string, number>();
  let left = 0;
  let best = 0;
  let bestLeft = 0;
  let bestRight = -1;

  const emit = (
    type: string,
    note: string,
    caption: string,
    right: number,
    tone?: 'good' | 'bad',
  ) =>
    frames.push({
      move: { type, note, caption, ...(tone !== undefined ? { tone } : {}) },
      state: {
        chars,
        left,
        right,
        inWindow: right >= left ? chars.slice(left, right + 1).join('') : '',
        best,
        bestLeft,
        bestRight,
        done: type === 'DONE',
      },
    });

  emit(
    'INIT',
    `"${s}"`,
    `Grow a window one character at a time and remember where each character was last seen. When the incoming character was last seen inside the window, jump the left edge just past that spot; track the longest window.`,
    -1,
  );

  for (let right = 0; right < chars.length; right++) {
    const c = chars[right]!;
    const previous = lastSeen.get(c);
    const span = () => `"${chars.slice(left, right + 1).join('')}" spans [${left}, ${right}]`;
    if (previous !== undefined && previous >= left) {
      left = previous + 1;
      emit(
        'JUMP',
        `left → ${left}`,
        `'${c}' was last seen at index ${previous}, inside the window, so jump left to ${left}. Window ${span()}.`,
        right,
      );
    } else if (previous !== undefined) {
      emit(
        'STALE',
        `stale '${c}'`,
        `'${c}' was last seen at index ${previous}, left of the window, so left stays at ${left}. Window ${span()}.`,
        right,
      );
    } else {
      emit(
        'EXPAND',
        `add '${c}'`,
        `'${c}' is new, so extend the window to the right. Window ${span()}.`,
        right,
      );
    }
    lastSeen.set(c, right);
    const len = right - left + 1;
    if (len > best) {
      best = len;
      bestLeft = left;
      bestRight = right;
      emit(
        'BEST',
        `len ${best}`,
        `New longest window of length ${best}: "${chars.slice(left, right + 1).join('')}" at [${left}, ${right}].`,
        right,
      );
    }
  }

  emit(
    'DONE',
    `len ${best}`,
    chars.length === 0
      ? 'The string is empty, so the longest substring without repeating characters has length 0.'
      : `Scan complete. The longest substring without repeating characters has length ${best}: "${chars.slice(bestLeft, bestRight + 1).join('')}".`,
    chars.length - 1,
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<LSState>) {
  const s = frame.state;
  const hasWindow = s.right >= s.left && s.right >= 0;
  const pointers: ArrayPointer[] = [];
  if (s.left < s.chars.length) {
    pointers.push({ i: s.left, label: 'L', tone: 'accent', place: 'below' });
  }
  if (s.right >= 0) {
    pointers.push({ i: s.right, label: 'R', tone: 'bad', place: 'below' });
  }
  const tone = (i: number) => {
    if (s.done && i >= s.bestLeft && i <= s.bestRight) return 'match';
    return '';
  };
  const len = s.right >= s.left ? s.right - s.left + 1 : 0;
  return (
    <VizStage
      rail={
        <>
          <RailGroup label="window">
            <RailStat k="substr" v={s.inWindow || '∅'} tone="accent" />
            <RailStat k="len" v={len} />
          </RailGroup>
          <RailResult label="best" value={s.best} tone={s.done ? 'good' : 'accent'} />
        </>
      }
    >
      <ArrayRow
        values={s.chars}
        windowRange={hasWindow ? [s.left, s.right] : null}
        cellTone={tone}
        pointers={pointers}
      />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<LSState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const len = s.right >= s.left ? s.right - s.left + 1 : 0;
  return (
    <VizInspector>
      <VizStatRow k="window" v={`[${s.left}, ${s.right}]`} />
      <VizStatRow k="substring" v={s.inWindow || '∅'} />
      <VizStatRow k="length" v={len} />
      <VizStatRow k="best" v={s.best} />
      <VizStatRow
        k="best bounds"
        v={s.bestRight >= s.bestLeft ? `[${s.bestLeft}, ${s.bestRight}]` : '—'}
      />
    </VizInspector>
  );
}


const inputs = [
  { id: 'abcabcbb', label: '"abcabcbb"', value: { s: 'abcabcbb' } },
  { id: 'pwwkew', label: '"pwwkew"', value: { s: 'pwwkew' } },
  { id: 'bbbbb', label: '"bbbbb"', value: { s: 'bbbbb' } },
  {
    id: 'abba',
    label: '"abba"',
    value: { s: 'abba' },
    hint: "Expected 2: the last 'a' was seen at index 0, already left of the window (left = 2), so left must not jump back to 1.",
  },
  {
    id: 'empty',
    label: '""',
    value: { s: '' },
    hint: 'Expected 0: an empty string has no characters, so the longest window is empty.',
  },
];
const verdict = verdictAlwaysOk('longest');
const teaching = wireTeachingStack({
  record,
  View,
  inputs,
  verdict,
  practice: {
    quiz,
    codePieces,
    cases: { good: goodCases, bad: badCases, intro, goodLabel: 'window steps' },
    simulateQuestion: 'Does the left edge jump, stay, or does the window just grow?',
  },
});

export const longestSubstringPlugin = definePlugin<LSInput, LSState>({
  meta: {
    id: 'longest-substring',
    title: 'Longest Substring Without Repeating Characters',
    difficulty: 'Medium',
    tags: ['array', 'sliding-window'],
    summary:
      'Grow a window one character at a time; when a character repeats inside it, jump the left edge just past its last occurrence and keep the longest unique span.',
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(min(n, |Σ|))',
  },
  inputs,
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const best = frames[frames.length - 1]?.state.best ?? 0;
    return { ok: true, label: `len ${best}` };
  },
  code: { text: goSolution, lang: 'go', file: 'solution.go' },
  codePieces,
  quiz,
  tabs: teaching.tabs,
  wires: teaching.wires,
  editable: [{ key: 's', label: 'String', type: 'string' }],
});
