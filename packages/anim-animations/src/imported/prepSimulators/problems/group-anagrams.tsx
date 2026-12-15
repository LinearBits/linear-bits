import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import { ArrayRow, type ArrayPointer } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { workedPrepPracticeQuiz } from '../workedPrepPracticeQuizzes.ts';
import { cn } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty, vizText } from '@linear-anim/runtime';

interface GroupAnagramsInput {
  strs: string[];
}

interface GroupEntry {
  key: string;
  words: string[];
}

interface GroupAnagramsState {
  strs: string[];
  wi: number | null; // index of the word currently being processed
  word: string; // the word currently being processed (chars shown in ArrayRow)
  ci: number | null; // index of the character just counted
  key: string; // the word's letter counts so far, non-zero slots only (e.g. "a1e1t1")
  keyed: boolean; // every letter of the current word is counted, so `key` is final
  groups: GroupEntry[]; // buckets built so far, in insertion order
  hitKey: string | null; // key that just received the current word
  isNewGroup: boolean; // whether the current word started a fresh bucket
  done: boolean;
}

/**
 * The Go primary keys each word by string(cnt), its 26 letter counts. The
 * animation writes that key as its non-zero slots in alphabet order, so the
 * counts [a=1, e=1, t=1] read "a1e1t1"; an empty word keeps every slot at 0.
 */
function countsKey(counts: readonly number[]): string {
  let key = '';
  counts.forEach((count, slot) => {
    if (count > 0) key += `${String.fromCharCode(97 + slot)}${count}`;
  });
  return key;
}

const showKey = (key: string): string => key || 'all zeros';
const keyPhrase = (key: string): string => key || 'the all-zeros key';

const plural = (count: number, noun: string): string =>
  `${count} ${noun}${count === 1 ? '' : 's'}`;

function record({ strs }: GroupAnagramsInput): Frame<GroupAnagramsState>[] {
  const groups = new Map<string, string[]>();

  const snapshotGroups = (): GroupEntry[] =>
    [...groups.entries()].map(([key, words]) => ({ key, words: [...words] }));

  const { emit, frames } = createPrepRecorder<GroupAnagramsState>(() => ({
    strs,
    wi: null,
    word: '',
    ci: null,
    key: '',
    keyed: false,
    groups: snapshotGroups(),
    hitKey: null,
    isNewGroup: false,
    done: false,
  }));

  emit(
    'INIT',
    `${plural(strs.length, 'word')}`,
    `Group anagrams: two words are anagrams exactly when they use the same letters the same number of times. Give each word a key — its 26 letter counts — and put words that share a key into the same group.`,
    {},
  );

  for (let wi = 0; wi < strs.length; wi++) {
    const word = strs[wi]!;
    const counts = new Array<number>(26).fill(0);

    emit(
      'PICK',
      `word "${word}"`,
      word.length === 0
        ? `Take word ${wi}: "". It has no letters, so all 26 of its counts stay at 0.`
        : `Take word ${wi}: "${word}". Start its 26 letter counts at 0; the counts after every letter is tallied become its key.`,
      { wi, word },
    );

    for (let ci = 0; ci < word.length; ci++) {
      const ch = word[ci]!;
      const slot = ch.charCodeAt(0) - 97;
      const count = (counts[slot] ?? 0) + 1;
      counts[slot] = count;
      emit(
        'COUNT',
        `+${ch}`,
        `Count "${ch}" (index ${ci}): cnt[${ch}] is now ${count}. Counts so far: ${countsKey(counts)}.`,
        { wi, word, ci, key: countsKey(counts) },
      );
    }

    const key = countsKey(counts);
    const isNewGroup = !groups.has(key);
    emit(
      'KEY',
      `key ${showKey(key)}`,
      `${word.length === 0 ? 'The empty word’s key is all zeros' : `"${word}" is fully counted, so its key is ${key} (every other slot is 0)`}. ${isNewGroup ? 'No group has this key yet.' : 'A group with this key already exists.'}`,
      { wi, word, key, keyed: true },
    );

    const bucket = groups.get(key) ?? [];
    bucket.push(word);
    groups.set(key, bucket);
    emit(
      isNewGroup ? 'NEW_GROUP' : 'ADD',
      isNewGroup ? `new ${showKey(key)}` : `into ${showKey(key)}`,
      isNewGroup
        ? `Start a new group under ${keyPhrase(key)} and put "${word}" in it. There ${groups.size === 1 ? 'is' : 'are'} now ${plural(groups.size, 'group')}.`
        : `"${word}" has the same letter counts as the words under ${keyPhrase(key)}, so it is their anagram — append it to that group.`,
      { wi, word, key, keyed: true, hitKey: key, isNewGroup },
      'good',
    );
  }

  const families = [...groups.values()].map((words) => JSON.stringify(words)).join(', ');
  emit(
    'DONE',
    plural(groups.size, 'group'),
    `Every word is filed. Return the map's ${plural(groups.size, 'list')} — ${families} — one per anagram family; the groups and the words inside them may come in any order.`,
    { done: true },
    'good',
  );

  return frames;
}

function View({ frame }: PluginViewProps<GroupAnagramsState>) {
  const s = frame.state;
  const chars: string[] = s.word ? s.word.split('') : [];
  const pointers: ArrayPointer[] = [];
  if (s.ci !== null) pointers.push({ i: s.ci, label: 'c', tone: 'accent', place: 'above' });
  const tone = (i: number): string => {
    if (s.ci !== null) return i <= s.ci ? 'match' : '';
    return s.keyed ? 'match' : '';
  };

  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        {s.wi !== null && !s.done ? (
          <>
            word <span className="font-mono text-ink">{s.wi}</span>
            {s.word && (
              <>
                {' · '}
                <span className="font-mono text-ink">&quot;{s.word}&quot;</span>
              </>
            )}
          </>
        ) : (
          <>
            words:{' '}
            <span className="font-mono text-ink">[{s.strs.map((w) => `"${w}"`).join(', ')}]</span>
          </>
        )}
      </div>

      {chars.length > 0 ? (
        <ArrayRow values={chars} cellTone={tone} pointers={pointers} windowRange={null} />
      ) : (
        <div className={cn('mt-1', vizText.xs, 'text-ink3')}>—</div>
      )}

      <div className={cn('mt-1 font-mono', vizText.sm, 'text-ink3')}>
        key ={' '}
        <span className={cn('text-ink', s.hitKey !== null ? 'text-good' : undefined)}>
          {s.keyed || s.ci !== null ? showKey(s.key) : '—'}
        </span>
      </div>

      <div className={cn('mt-2 font-mono', vizText.xs, 'text-ink3')}>
        {s.groups.length === 0 ? (
          <span>groups {'{}'}</span>
        ) : (
          s.groups.map((g) => (
            <div key={g.key} className={cn(g.key === s.hitKey ? 'text-good' : 'text-ink3')}>
              {showKey(g.key)} → [{g.words.map((w) => `"${w}"`).join(', ')}]
            </div>
          ))
        )}
      </div>

      {s.done && (
        <div className={cn('mt-2 font-mono text-good', vizText.base)}>
          → {s.groups.length} group{s.groups.length === 1 ? '' : 's'}
        </div>
      )}
    </div>
  );
}

function Inspector({ frame }: InspectorProps<GroupAnagramsState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const totalWords = s.groups.reduce((acc, g) => acc + g.words.length, 0);
  return (
    <VizInspector>
      <VizStatRow k="word index" v={s.wi ?? '—'} />
      <VizStatRow k="word" v={s.word ? `"${s.word}"` : '—'} />
      <VizStatRow k="char index" v={s.ci ?? '—'} />
      <VizStatRow k="key (counts)" v={s.keyed || s.ci !== null ? showKey(s.key) : '—'} />
      <VizStatRow k="groups" v={s.groups.length} />
      <VizStatRow k="words placed" v={totalWords} />
    </VizInspector>
  );
}

export const manifestId = 'prep-strings-group-anagrams';
export const title = 'Group anagrams';










const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-strings-group-anagrams');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'ga1',
      label: '["eat","tea","tan","ate","nat","bat"]',
      value: { strs: ['eat', 'tea', 'tan', 'ate', 'nat', 'bat'] },
    },
    {
      id: 'ga2',
      label: '["abc","cba","xyz"]',
      value: { strs: ['abc', 'cba', 'xyz'] },
    },
    {
      id: 'ga3',
      label: '["ad","bc","aab","abb","da",""]',
      value: { strs: ['ad', 'bc', 'aab', 'abb', 'da', ''] },
      hint: 'Five groups: ["ad","da"], ["bc"], ["aab"], ["abb"], [""]. ad and bc have equal letter-code sums and aab and abb use the same letter set, but only equal letter counts make anagrams; the empty word is its own group.',
    },
  ] satisfies SampleInput<GroupAnagramsInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as GroupAnagramsState | undefined;
    const groups = s?.groups ?? [];
    return { ok: groups.length > 0, label: JSON.stringify(groups.map((g) => g.words)) };
  },
};
