import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { designPracticeQuiz } from '../designPracticeQuizzes';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import { ArrayCanvas } from './array-canvas';
import { KVMap, type KVSpec, OutputPill, type OutputItem, Pane } from './hash-family-kit';
import { OpBanner, dkMeta, dkSteps } from './design-family-kit';

type PhoneOp =
  | { kind: 'add'; number: string; name: string }
  | { kind: 'lookup'; number: string }
  | { kind: 'suggest'; prefix: string };

interface PhoneInput {
  ops: PhoneOp[];
}

interface PhoneState {
  contacts: Record<string, string>;
  suggestions: string[];
  op: string;
  result: string;
  found: boolean | null;
  /** Return value of every lookup/suggest call so far. */
  answers: string[];
  done: boolean;
}

interface PhoneNode {
  children: Record<string, PhoneNode>;
  names: string[];
}

function emptyPhoneNode(): PhoneNode {
  return { children: {}, names: [] };
}

function record({ ops }: PhoneInput): Frame<PhoneState>[] {
  const contacts: Record<string, string> = {};
  const root = emptyPhoneNode();
  const answers: string[] = [];

  const { emit, frames } = createPrepRecorder<PhoneState>(() => ({
    contacts: { ...contacts },
    suggestions: [],
    op: '',
    result: '',
    found: null,
    answers: answers.slice(),
    done: false,
  }));

  emit(
    'INIT',
    'empty trie',
    'Phone Directory: a map number → name answers lookup; a digit trie answers suggest, because addContact appends the name to the root and every node on the number’s digit path, so a prefix node already lists the names below it, in insertion order.',
    {},
  );

  for (const o of ops) {
    if (o.kind === 'add') {
      contacts[o.number]! = o.name;
      let node = root;
      node.names.push(o.name);
      for (const ch of o.number) {
        if (!node.children[ch]!) node.children[ch]! = emptyPhoneNode();
        node = node.children[ch]!;
        node.names.push(o.name);
      }
      emit(
        'ADD',
        `${o.number}→${o.name}`,
        `addContact("${o.number}", "${o.name}"): map ${o.number} → ${o.name}, then append ${o.name} to the root and the trie nodes ${[...o.number].map((_, i) => o.number.slice(0, i + 1)).join(', ')}.`,
        { op: `add ${o.number}`, contacts: { ...contacts } },
      );
    } else if (o.kind === 'lookup') {
      const name = contacts[o.number]!;
      const found = name !== undefined;
      answers.push(found ? name : 'none');
      emit(
        found ? 'LOOKUP' : 'MISS',
        o.number,
        `lookup("${o.number}"): one map read → ${found ? `"${name}"` : 'no such number, so nothing is returned'}.`,
        { op: `lookup ${o.number}`, result: name ?? '', found, contacts: { ...contacts } },
        found ? 'good' : 'bad',
      );
    } else {
      let node: PhoneNode | undefined = root;
      let missing = '';
      for (const ch of o.prefix) {
        const next: PhoneNode | undefined = node?.children[ch];
        node = next;
        if (!node) {
          missing = ch;
          break;
        }
      }
      const suggestions = node ? [...node.names] : [];
      answers.push(`[${suggestions.join(', ')}]`);
      emit(
        'SUGGEST',
        suggestions.join(', ') || 'none',
        node
          ? `suggest("${o.prefix}"): walk ${o.prefix.length} digit(s) and read that node's names → [${suggestions.join(', ')}].`
          : `suggest("${o.prefix}"): no child for digit ${missing}, so no number has this prefix → [].`,
        { op: `suggest ${o.prefix}`, suggestions, result: suggestions.join(', ') },
        'good',
      );
    }
  }

  emit(
    'DONE',
    `${Object.keys(contacts).length} contacts`,
    `Done. lookup/suggest returned ${answers.join('; ') || 'nothing'}.`,
    { op: 'done', done: true },
    'good',
  );
  return frames;
}

function View({ frame, previousFrame }: PluginViewProps<PhoneState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const prev = previousFrame?.state;

  const isSuggest = s.op.startsWith('suggest');
  const isLookup = s.op.startsWith('lookup');
  const arg = s.op.split(' ').slice(1).join(' ');

  const step = s.done ? 3 : isSuggest ? 2 : isLookup ? 1 : 0;
  const tone = s.found === false ? 'bad' : s.found === true || isSuggest || s.done ? 'good' : 'now';

  const contactEntries: KVSpec[] = Object.entries(s.contacts).map(([num, name]) => ({
    k: `📞 ${num}`,
    v: name,
    state:
      isLookup && arg === num
        ? 'hit'
        : isSuggest && num.startsWith(arg)
          ? 'bumped'
          : prev && prev.contacts[num] === undefined
            ? 'fresh'
            : 'idle',
  }));

  // Derive key prefix nodes from stored contacts in insertion order
  const prefixMap = new Map<string, string[]>();
  const allNames = Object.values(s.contacts);
  if (allNames.length > 0) prefixMap.set('"" (root)', allNames);
  for (const [num, name] of Object.entries(s.contacts)) {
    for (let len = 1; len <= Math.min(4, num.length); len++) {
      const p = num.slice(0, len);
      const list = prefixMap.get(p) ?? [];
      list.push(name);
      prefixMap.set(p, list);
    }
  }
  const trieEntries: KVSpec[] = [...prefixMap.entries()].slice(0, 8).map(([p, names]) => ({
    k: `prefix ${p}`,
    v: `[${names.join(', ')}]`,
    state: isSuggest && (p === arg || (arg === '' && p.startsWith('""'))) ? 'hit' : 'idle',
  }));

  const outItems: OutputItem[] = s.answers.map((ans, i) => ({
    text: ans,
    fresh: i === s.answers.length - 1 && prev?.answers.length !== s.answers.length,
    tag: ans === 'none' ? 'miss' : undefined,
  }));

  return (
    <ArrayCanvas
      className="hk-board dk-board"
      steps={dkSteps(
        'addContact updates map & digit trie path',
        'lookup(num) reads contacts[num] O(1)',
        'suggest(prefix) walks digits & returns node.names',
        'preserve insertion order',
      )}
      step={step}
      story={frame.move.caption}
      meta={dkMeta([
        { k: 'contacts', v: Object.keys(s.contacts).length, tone: 'mem' },
        { k: 'op', v: s.op || 'init', tone: 'now' },
        ...(s.result ? [{ k: 'result', v: s.result, tone: 'good' as const }] : []),
      ])}
    >
      <div className="hk-split">
        <OpBanner
          badge={s.done ? 'DONE' : (s.op.split(' ')[0] || 'INIT').toUpperCase()}
          sig={
            s.op
              ? `${s.op} → ${s.result || (s.found === false ? 'none (miss)' : '[]')}`
              : 'PhoneDirectory()'
          }
          tone={tone}
          pills={[
            { label: 'contacts', value: Object.keys(s.contacts).length, tone: 'mem' },
            ...(isLookup && s.found !== null
              ? [
                  {
                    label: 'lookup',
                    value: s.found ? s.result : 'miss',
                    tone: (s.found ? 'good' : 'bad') as 'good' | 'bad',
                  },
                ]
              : []),
            ...(isSuggest
              ? [
                  {
                    label: 'suggestions',
                    value: `[${s.suggestions.join(', ')}]`,
                    tone: 'good' as const,
                  },
                ]
              : []),
          ]}
        />

        <div className="hk-row">
          <Pane
            label="Direct Hash Map — contacts[number] → name"
            tag="O(1) exact lookup"
            tagTone={s.found === false ? 'bad' : 'look'}
          >
            <KVMap entries={contactEntries} emptyText="no contacts added yet" />
          </Pane>
          <Pane
            label="Digit Trie Prefix Lists — node.names (Insertion Order)"
            tag="O(|prefix|) suggest"
            tagTone="mem"
          >
            <KVMap entries={trieEntries} emptyText="digit trie empty" />
          </Pane>
        </div>

        <OutputPill
          label="lookup() / suggest() Return Stream"
          items={outItems}
          tone={s.found === false ? 'bad' : 'good'}
          emptyText="no queries yet"
        />
      </div>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<PhoneState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="op" v={s.op || '—'} />
      <VizStatRow k="contacts" v={Object.keys(s.contacts).length} />
      <VizStatRow k="found" v={s.found === null ? '—' : s.found ? 'yes' : 'no'} />
      <VizStatRow k="suggestions" v={s.suggestions.length ? s.suggestions.join(', ') : '—'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-design-phone-directory';
export const title = 'Phone directory';

const practiceQuiz: QuizQuestion[] = designPracticeQuiz('phone-directory');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'ph1',
      label: 'add, lookup, suggest',
      value: {
        ops: [
          { kind: 'add', number: '123', name: 'Alice' },
          { kind: 'add', number: '124', name: 'Bob' },
          { kind: 'lookup', number: '123' },
          { kind: 'suggest', prefix: '12' },
        ],
      },
    },
    {
      id: 'ph2',
      label: 'adds out of number order, branching and empty prefixes, missing lookup',
      value: {
        ops: [
          { kind: 'add', number: '5550100', name: 'Dana' },
          { kind: 'add', number: '5551234', name: 'Fay' },
          { kind: 'add', number: '5550199', name: 'Eli' },
          { kind: 'suggest', prefix: '5550' },
          { kind: 'suggest', prefix: '5551' },
          { kind: 'suggest', prefix: '556' },
          { kind: 'suggest', prefix: '' },
          { kind: 'lookup', number: '5550199' },
          { kind: 'lookup', number: '5550000' },
        ],
      },
      hint: 'Suggestions [Dana, Eli], [Fay], [] (no number starts with 556) and [Dana, Fay, Eli] for the empty prefix, which every number starts with: names come back in the order the contacts were added, not in number order (Eli, 5550199, was added last). lookup then gives Eli and nothing for the unknown 5550000.',
    },
  ] satisfies SampleInput<PhoneInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as PhoneState | undefined;
    return s?.done ? { ok: true, label: s.answers.join('; ') } : { ok: false, label: 'incomplete' };
  },
};
