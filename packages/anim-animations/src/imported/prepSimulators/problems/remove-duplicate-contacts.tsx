import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { workedPrepPracticeQuiz } from '../workedPrepPracticeQuizzes.ts';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import { ArrayCanvas } from './array-canvas';
import {
  ChipList,
  HashRow,
  MapShelf,
  type RowCell,
  type RowLink,
  type ShelfProbe,
  type TileTone,
  type Tone,
} from './hash-family-kit';

interface Contact {
  id: number;
  emails: string[];
}

interface ContactsInput {
  contacts: Contact[];
}

interface ContactsState {
  ids: number[]; // contact ids in input order (the ArrayRow cells)
  parent: [number, number][]; // union-find parent map as id->parent entries
  emailOwner: [string, number][]; // email -> first contact id that claimed it
  i: number | null; // index (in ids) of the contact being processed
  owner: number | null; // existing owner id we union with (its index)
  email: string | null; // email currently inspected
  roots: number[]; // distinct group roots emitted so far (final answer ids)
  kept?: Contact[]; // the returned records, set on the DONE frame
  done: boolean;
}

function record({ contacts }: ContactsInput): Frame<ContactsState>[] {
  const ids = contacts.map((c) => c.id);
  const idxOf = (id: number) => ids.indexOf(id);

  const parent = new Map<number, number>();
  const find = (x: number): number => {
    let r = x;
    while (parent.get(r) !== r) {
      const gp = parent.get(parent.get(r)!)!;
      parent.set(r, gp);
      r = parent.get(r)!;
    }
    return r;
  };
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(rb, ra);
  };
  // Root lookup for captions only: no path halving, so the parent map shown on
  // each frame stays exactly what the Go reference would hold at that point.
  const rootOf = (x: number): number => {
    let r = x;
    while (parent.get(r) !== r) r = parent.get(r)!;
    return r;
  };

  const emailOwner = new Map<string, number>();
  const byId = new Map<number, Contact>();

  const { emit, frames } = createPrepRecorder<ContactsState>(() => ({
    ids,
    parent: [...parent.entries()],
    emailOwner: [...emailOwner.entries()],
    i: null,
    owner: null,
    email: null,
    roots: [],
    done: false,
  }));

  emit(
    'INIT',
    `${contacts.length} contacts`,
    `Remove duplicate contacts: two contacts are the same person if they share an email, directly or through a chain of shared emails. We use union-find — each contact starts as its own group, any shared email unions two groups into one, and each group is reported once by its root contact.`,
    {},
  );

  // Pass 1: build the union-find structure by scanning every email.
  for (let ci = 0; ci < contacts.length; ci++) {
    const c = contacts[ci]!;
    parent.set(c!.id, c!.id);
    byId.set(c!.id, c!);
    emit(
      'CLAIM_CONTACT',
      `id ${c!.id}`,
      `Register contact #${c!.id} as the root of its own group: parent[${c!.id}] = ${c!.id}. Now scan its ${c!.emails.length} email(s).`,
      { i: ci },
    );

    for (const e of c!.emails) {
      const existing = emailOwner.get(e);
      if (existing !== undefined) {
        const rc = rootOf(c!.id);
        const ro = rootOf(existing);
        const effect =
          rc === ro
            ? `Both already share root #${rc}, so nothing changes.`
            : `Union the groups: root #${ro} now points to #${rc}, so #${rc} is the root of the merged group.`;
        emit(
          'UNION',
          `${e} → id ${existing}`,
          `Email "${e}" is already owned by contact #${existing}, so #${c!.id} and #${existing} are the same person. ${effect}`,
          { i: ci, owner: idxOf(existing), email: e },
          'good',
        );
        union(c!.id, existing);
      } else {
        emailOwner.set(e, c!.id);
        emit(
          'OWN_EMAIL',
          `${e} → id ${c!.id}`,
          `Email "${e}" is new, so contact #${c!.id} claims it: emailOwner["${e}"] = ${c!.id}.`,
          { i: ci, email: e },
        );
      }
    }
  }

  // Pass 2: emit one contact per distinct root.
  const seen = new Set<number>();
  const roots: number[] = [];
  for (let ci = 0; ci < contacts.length; ci++) {
    const c = contacts[ci]!;
    const root = find(c!.id);
    if (seen.has(root)) {
      emit(
        'SKIP',
        `id ${c!.id} dup`,
        `Contact #${c!.id} resolves to root #${root}, which we already kept — skip it as a duplicate.`,
        { i: ci, owner: idxOf(root) },
        'bad',
      );
      continue;
    }
    seen.add(root);
    roots.push(root);
    emit(
      'KEEP',
      `keep id ${root}`,
      `Contact #${c!.id} resolves to root #${root}, seen for the first time — keep the root contact #${root}, unchanged, as this group's one record.`,
      { i: ci, owner: idxOf(root), roots: [...roots] },
      'good',
    );
  }

  emit(
    'DONE',
    `${roots.length} unique`,
    `Done. ${contacts.length} input contacts collapse to ${roots.length} unique ${roots.length === 1 ? 'person' : 'people'}: ${roots.map((r) => `#${r}`).join(', ')}.`,
    { roots: [...roots], kept: roots.map((r) => byId.get(r)!), done: true },
    'good',
  );
  return frames;
}

const CONTACTS_STEPS = [
  { id: 'claim', label: 'Claim' },
  { id: 'email', label: 'Own · union' },
  { id: 'resolve', label: 'Resolve roots' },
  { id: 'kept', label: 'Kept' },
] as const;

function View({ frame }: PluginViewProps<ContactsState>) {
  const s = frame.state;
  const move = frame.move.type;
  const resolving = move === 'SKIP' || move === 'KEEP';
  const step = s.done ? 3 : resolving ? 2 : move === 'OWN_EMAIL' || move === 'UNION' ? 1 : 0;
  // parent as this frame reads it; on UNION, preview the merge the caption describes.
  const parent = new Map(s.parent);
  const rootOf = (x: number) => {
    let r = x;
    for (let hops = 0; parent.has(r) && parent.get(r) !== r && hops <= s.ids.length; hops++) r = parent.get(r)!;
    return r;
  };
  const curId = s.i !== null ? s.ids[s.i]! : null;
  const ownerId = s.owner !== null && s.owner >= 0 ? s.ids[s.owner]! : null;
  let merged: number | null = null;
  if (move === 'UNION' && curId !== null && ownerId !== null) {
    const rc = rootOf(curId);
    const ro = rootOf(ownerId);
    if (rc !== ro) {
      parent.set(ro, rc);
      merged = ro;
    }
  }
  const groups = [...parent].filter(([id, p]) => id === p).length;
  // Roots kept so far: SKIP frames do not carry the list, so resolve ids[0..i] again.
  const kept: number[] = s.done
    ? s.roots
    : resolving && s.i !== null
      ? [...new Set(s.ids.slice(0, s.i + 1).map(rootOf))]
      : [];
  const keptSet = new Set(kept);
  const story = s.done
    ? `${s.ids.length} contacts → ${s.roots.length} kept`
    : curId === null
      ? `${s.ids.length} contacts · union by email`
      : move === 'CLAIM_CONTACT'
        ? `parent[${curId}] = ${curId}`
        : move === 'OWN_EMAIL'
          ? `owner[${s.email}] = ${curId}`
          : move === 'UNION'
            ? `${s.email} → #${ownerId} · ${merged === null ? 'same root' : 'union'}`
            : `#${curId} → root ${ownerId} · ${move === 'KEEP' ? 'keep' : 'dup'}`;
  const cells: RowCell[] = s.ids.map((id, index) => {
    let tone: Tone | '' = '';
    if (s.done) tone = keptSet.has(id) ? 'good' : 'dim';
    else if (resolving) {
      if (keptSet.has(id)) tone = 'good';
      else if (index === s.i) tone = move === 'SKIP' ? 'bad' : 'now';
      else if (s.i !== null && index < s.i) tone = 'dim';
    } else if (s.i !== null) {
      if (index === s.i) tone = 'now';
      else if (move === 'UNION' && index === s.owner) tone = 'look';
      else if (index < s.i) tone = 'mem';
    }
    const p = parent.get(id);
    if (p === undefined) return { value: `#${id}`, tone };
    return {
      value: `#${id}`,
      tone,
      sub: p === id ? 'root' : `↑${p}`,
      subTone:
        id === merged
          ? 'good'
          : (s.done || resolving) && keptSet.has(id)
            ? 'good'
            : p === id
              ? ''
              : 'mem',
    };
  });
  const links: RowLink[] =
    s.i === null || s.owner === null || s.owner < 0 || s.done
      ? []
      : move === 'UNION'
        ? [{ from: s.i, to: s.owner, tone: 'good', label: s.email ?? 'same' }]
        : move === 'KEEP'
          ? [{ from: s.i, to: s.owner, tone: 'good', label: 'root' }]
          : move === 'SKIP'
            ? [{ from: s.i, to: s.owner, tone: 'bad', label: 'dup' }]
            : [];
  const probe: ShelfProbe | null =
    s.email === null
      ? null
      : move === 'UNION'
        ? { k: s.email, state: 'hit', note: `#${ownerId}` }
        : move === 'OWN_EMAIL'
          ? { k: s.email, state: 'miss', note: 'unowned' }
          : null;
  const emailTone = (email: string): TileTone | undefined => {
    if (s.done || resolving) return 'dim';
    if (email !== s.email) return undefined;
    return move === 'UNION' ? 'hit' : move === 'OWN_EMAIL' ? 'new' : undefined;
  };
  const rootAt = ownerId !== null ? rootOf(ownerId) : null;
  return (
    <ArrayCanvas
      className="hk-board hk-dense"
      steps={CONTACTS_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'contacts', v: String(s.ids.length) },
        { k: 'email', v: s.email ?? '—' },
        { k: 'groups', v: groups ? String(groups) : '—' },
        {
          k: 'kept',
          v: s.done || resolving ? String(kept.length) : '…',
          ...(s.done ? { tone: 'yes' as const } : {}),
        },
      ]}
    >
      <HashRow
        cells={cells}
        linkGutter
        pointers={[{ at: s.done ? null : s.i, label: 'i' }]}
        links={links}
      />
      <MapShelf
        label="emailOwner"
        kv="email → id"
        probe={probe}
        limit={8}
        tiles={s.emailOwner.map(([email, id]) => ({
          id: email,
          k: email,
          v: `#${id}`,
          tone: emailTone(email),
        }))}
      />
      <ChipList
        label="kept"
        items={kept.map((root) => ({
          id: String(root),
          v: `#${root}`,
          tone: s.done
            ? 'pick'
            : root === rootAt
              ? move === 'KEEP'
                ? 'new'
                : 'hit'
              : undefined,
        }))}
      />
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<ContactsState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="total contacts" v={s.ids.length} />
      <VizStatRow k="current id" v={s.i !== null ? s.ids[s.i]! : '—'} />
      <VizStatRow k="email" v={s.email ?? '—'} />
      <VizStatRow k="emails seen" v={s.emailOwner.length} />
      <VizStatRow k="groups so far" v={new Set(s.parent.map(([, p]) => p)).size || '—'} />
      <VizStatRow k="kept (unique)" v={s.roots.length > 0 || s.done ? s.roots.length : '…'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-hash-maps-remove-duplicate-contacts';
export const title = 'Remove duplicate contacts';









const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-hash-maps-remove-duplicate-contacts');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'rdc1',
      label: '4 contacts, 2 people',
      value: {
        contacts: [
          { id: 1, emails: ['a@x', 'b@x'] },
          { id: 2, emails: ['b@x'] },
          { id: 3, emails: ['c@x'] },
          { id: 4, emails: ['c@x', 'd@x'] },
        ],
      },
    },
    {
      id: 'rdc2',
      label: '3 contacts, all distinct',
      value: {
        contacts: [
          { id: 1, emails: ['p@x'] },
          { id: 2, emails: ['q@x'] },
          { id: 3, emails: ['r@x'] },
        ],
      },
    },
    {
      id: 'rdc3',
      label: '4 contacts chained into 1 person',
      value: {
        contacts: [
          { id: 1, emails: ['a@x'] },
          { id: 2, emails: ['b@x'] },
          { id: 3, emails: ['a@x', 'b@x'] },
          { id: 4, emails: ['a@x'] },
        ],
      },
      hint: 'Contacts 1 and 2 share no email, but 3 holds both a@x and b@x and 4 shares a@x, so all four are one person. Only the root, contact 4 (the last of the group), is kept: [{ID 4, Emails [a@x]}].',
    },
  ] satisfies SampleInput<ContactsInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as ContactsState | undefined;
    const rows = (s?.kept ?? []).map((c) => `{ID ${c.id}, Emails [${c.emails.join(', ')}]}`);
    return { ok: true, label: `[${rows.join(', ')}]` };
  },
};
