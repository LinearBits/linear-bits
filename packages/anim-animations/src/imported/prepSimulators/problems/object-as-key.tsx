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
  diffMap,
  HashRow,
  MapShelf,
  type RowCell,
  type ShelfProbe,
  type TileTone,
  type Tone,
} from './hash-family-kit';

interface Student {
  ID: number;
  Name: string;
}

/** One grade row: the whole student record and that student's grade. */
interface Graded {
  Student: Student;
  Grade: number;
}

interface ObjectAsKeyInput {
  students: Student[];
  grades: Graded[];
}

interface ResultEntry {
  at: number; // index in students that produced this row
  student: Student;
  grade: number;
}

interface ObjectAsKeyState {
  students: Student[];
  grades: Graded[];
  filed: number; // grade rows filed into the map so far
  g: number | null; // grade row being filed this step
  i: number | null; // index of the student currently being looked up
  probeKey: string | null; // the composite key being looked up this step
  found: number | null; // grade pulled out of the map this step, if any
  result: ResultEntry[]; // rows emitted so far, in students order
  done: boolean;
}

// Compose the same composite identity Go uses for a struct key: every field
// participates, so two students match only when BOTH ID and Name are equal.
function keyOf(s: Student): string {
  return `${s.ID}|${s.Name}`;
}

function show(s: Student): string {
  return `{${s.ID},"${s.Name}"}`;
}

function rowsLabel(result: ResultEntry[]): string {
  return result.length
    ? result.map((e) => `{${e.student.ID},${e.student.Name}} → ${e.grade}`).join(', ')
    : '[] (no matches)';
}

function record({ students, grades }: ObjectAsKeyInput): Frame<ObjectAsKeyState>[] {
  const gradeOf = new Map<string, number>();
  const result: ResultEntry[] = [];
  const snapshot = () => result.map((e) => ({ ...e }));

  const { emit, frames } = createPrepRecorder<ObjectAsKeyState>(() => ({
    students,
    grades,
    filed: 0,
    g: null,
    i: null,
    probeKey: null,
    found: null,
    result: [],
    done: false,
  }));

  emit(
    'INIT',
    `${students.length} students, ${grades.length} grade rows`,
    `Object as key: file every grade row in a map keyed by the whole student record {ID, Name}, then walk the students list and emit a {Student, Grade} row for each student whose exact record is in the map. A lookup matches only when BOTH ID and Name are equal.`,
    {},
  );

  for (let g = 0; g < grades.length; g++) {
    const row = grades[g]!;
    gradeOf.set(keyOf(row.Student), row.Grade);
    emit(
      'FILE',
      `gradeOf[${show(row.Student)}] = ${row.Grade}`,
      `File grade row ${g}: gradeOf[${show(row.Student)}] = ${row.Grade}. The key is the whole struct, so Go hashes and compares both fields.`,
      { filed: g + 1, g },
    );
  }

  for (let i = 0; i < students.length; i++) {
    const s = students[i]!;
    const k = keyOf(s);
    emit(
      'PROBE',
      `gradeOf[${show(s)}]`,
      `Look up student ${show(s)} with the two-value read grade, ok := gradeOf[s]; the key is the pair (${s.ID}, "${s.Name}").`,
      { filed: grades.length, i, probeKey: k, result: snapshot() },
    );

    if (gradeOf.has(k)) {
      const grade = gradeOf.get(k)!;
      const again = result.some((e) => keyOf(e.student) === k);
      result.push({ at: i, student: s, grade });
      const hit =
        grade === 0
          ? 'Hit — ok is true, so the grade 0 still counts (testing the value instead of ok would skip it).'
          : `Hit — ok is true and the grade is ${grade}.`;
      const repeat = again ? ' This student is listed again, so it gets another row.' : '';
      emit(
        'COPY',
        `+ {${s.ID},${s.Name}} → ${grade}`,
        `${hit}${repeat} Append the row {Student: ${show(s)}, Grade: ${grade}}.`,
        { filed: grades.length, i, probeKey: k, found: grade, result: snapshot() },
        'good',
      );
    } else {
      const near = grades
        .map((row) => row.Student)
        .filter((g) => g.ID === s.ID || g.Name === s.Name)
        .map((g) => `${show(g)} (same ${g.ID === s.ID ? 'ID' : 'Name'})`);
      const nearText = near.length
        ? `The map holds ${near.join(' and ')}, but a struct key needs every field equal`
        : `No grade row shares its ID or its Name`;
      emit(
        'MISS',
        `no entry`,
        `Miss — ok is false: no key has both ID ${s.ID} and Name "${s.Name}". ${nearText}, so this student gets no row.`,
        { filed: grades.length, i, probeKey: k, result: snapshot() },
        'bad',
      );
    }
  }

  emit(
    'DONE',
    `${result.length} rows`,
    `Done. ${result.length} of the ${students.length} entries in the students list produced a row, in list order: ${rowsLabel(result)}. Filing the ${grades.length} grade rows and making ${students.length} expected-O(1) lookups is O(n + g).`,
    { filed: grades.length, done: true, result: snapshot() },
    'good',
  );
  return frames;
}

const OBJECT_KEY_STEPS = [
  { id: 'file', label: 'File grades' },
  { id: 'probe', label: 'Look up' },
  { id: 'row', label: 'Row or skip' },
  { id: 'rows', label: 'Rows' },
] as const;

/** The struct key as the board writes it: both fields, so near misses read as different keys. */
const brace = (st: Student) => `{${st.ID},${st.Name}}`;

/** gradeOf as filed so far, one entry per distinct key (a later row overwrites). */
function filedEntries(grades: readonly Graded[], filed: number): [string, number][] {
  const map = new Map<string, number>();
  for (const row of grades.slice(0, filed)) map.set(keyOf(row.Student), row.Grade);
  return [...map];
}

function View({ frame, previousFrame }: PluginViewProps<ObjectAsKeyState>) {
  const s = frame.state;
  const move = frame.move.type;
  const step = s.done ? 3 : move === 'COPY' || move === 'MISS' ? 2 : move === 'PROBE' ? 1 : 0;
  const entries = filedEntries(s.grades, s.filed);
  const prev = previousFrame
    ? filedEntries(previousFrame.state.grades, previousFrame.state.filed)
    : null;
  const diff = diffMap(entries, prev);
  const studentOf = new Map(s.grades.map((row) => [keyOf(row.Student), row.Student]));
  const cur = s.i !== null ? s.students[s.i]! : null;
  const filing = move === 'FILE' && s.g !== null ? keyOf(s.grades[s.g]!.Student) : null;
  const gradeAt = new Map(s.result.map((e) => [e.at, e.grade]));
  const everHit = new Set(s.result.map((e) => keyOf(e.student)));
  const answered = move === 'COPY' || move === 'MISS';
  // Students already looked up: every index before i, plus i once the map answered.
  const looked = (index: number) =>
    s.done || (s.i !== null && (index < s.i || (index === s.i && answered)));
  const story = s.done
    ? `${s.result.length} rows from ${s.students.length} students`
    : filing !== null
      ? `gradeOf[${brace(s.grades[s.g!]!.Student)}] = ${s.grades[s.g!]!.Grade}`
      : cur === null
        ? `file ${s.grades.length} grades, look up ${s.students.length}`
        : move === 'PROBE'
          ? `gradeOf[${brace(cur)}] ?`
          : move === 'COPY'
            ? `${brace(cur)} hit → row ${s.found}`
            : `${brace(cur)} miss · no row`;
  const cells: RowCell[] = s.students.map((st, index) => {
    const grade = gradeAt.get(index);
    let tone: Tone | '' = '';
    if (s.done) tone = grade !== undefined ? 'good' : 'dim';
    else if (index === s.i) tone = move === 'COPY' ? 'good' : move === 'MISS' ? 'bad' : 'now';
    else if (looked(index)) tone = grade !== undefined ? 'mem' : 'dim';
    const base = { value: st.Name, index: `ID ${st.ID}`, tone };
    if (looked(index)) {
      return grade !== undefined
        ? { ...base, sub: `→ ${grade}`, subTone: 'good' as const }
        : { ...base, sub: 'no row', subTone: 'bad' as const };
    }
    return index === s.i && move === 'PROBE'
      ? { ...base, sub: 'ok?', subTone: 'look' as const }
      : base;
  });
  const probe: ShelfProbe | null =
    cur === null || s.done
      ? null
      : move === 'PROBE'
        ? { k: brace(cur), state: 'ask', note: 'in map?' }
        : move === 'COPY'
          ? { k: brace(cur), state: 'hit', note: `ok · ${s.found}` }
          : move === 'MISS'
            ? { k: brace(cur), state: 'miss', note: 'not ok' }
            : null;
  const curKey = cur ? keyOf(cur) : null;
  const tileTone = (key: string): TileTone | undefined => {
    if (s.done) return everHit.has(key) ? 'pick' : 'dim';
    if (key === filing) return diff.was.has(key) ? 'bump' : 'new';
    if (move === 'COPY' && key === curKey) return 'hit';
    if (move === 'MISS' && cur) {
      // A near miss: one field matches, but a struct key needs both.
      const st = studentOf.get(key);
      if (st && (st.ID === cur.ID || st.Name === cur.Name)) return 'miss';
    }
    return undefined;
  };
  return (
    <ArrayCanvas
      className="hk-board hk-dense"
      steps={OBJECT_KEY_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'filed', v: `${s.filed}/${s.grades.length}` },
        {
          k: 'lookup',
          v:
            move === 'PROBE'
              ? '…'
              : move === 'COPY'
                ? `ok, ${s.found}`
                : move === 'MISS'
                  ? 'not ok'
                  : '—',
        },
        {
          k: 'rows',
          v: String(s.result.length),
          ...(s.done ? { tone: s.result.length > 0 ? ('yes' as const) : ('no' as const) } : {}),
        },
      ]}
    >
      <HashRow cells={cells} pointers={[{ at: s.done ? null : s.i, label: 'i' }]} />
      <MapShelf
        label="gradeOf"
        kv="{ID,Name} → grade"
        probe={probe}
        limit={8}
        empty="no grades filed"
        tiles={entries.map(([key, grade]) => ({
          id: key,
          k: studentOf.has(key) ? brace(studentOf.get(key)!) : key,
          v: grade,
          tone: tileTone(key),
          ...(diff.was.has(key) ? { was: diff.was.get(key) as number } : {}),
        }))}
      />
      <ChipList
        label="rows"
        items={s.result.map((e, n) => ({
          id: `${e.at}`,
          v: `${brace(e.student)} → ${e.grade}`,
          tone: s.done ? 'pick' : move === 'COPY' && n === s.result.length - 1 ? 'hit' : undefined,
        }))}
      />
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<ObjectAsKeyState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const cur = s.i !== null ? s.students[s.i]! : null;
  return (
    <VizInspector>
      <VizStatRow k="students" v={s.students.length} />
      <VizStatRow k="map size" v={s.filed} />
      <VizStatRow k="i" v={s.i ?? '—'} />
      <VizStatRow k="key {ID,Name}" v={cur ? `{${cur.ID}, ${cur.Name}}` : '—'} />
      <VizStatRow
        k="lookup"
        v={s.found !== null ? `hit ${s.found}` : s.probeKey !== null ? 'miss' : '—'}
      />
      <VizStatRow k="rows" v={s.result.length} />
    </VizInspector>
  );
}

export const manifestId = 'prep-hash-maps-object-as-key';
export const title = 'Object as key';

const sampleA: ObjectAsKeyInput = {
  students: [
    { ID: 1, Name: 'Ana' },
    { ID: 2, Name: 'Ben' },
    { ID: 3, Name: 'Cleo' },
    { ID: 1, Name: 'Ben' }, // same ID as Ana, same Name as {2, Ben} → must NOT match
  ],
  grades: [
    { Student: { ID: 1, Name: 'Ana' }, Grade: 95 },
    { Student: { ID: 2, Name: 'Ben' }, Grade: 80 },
    { Student: { ID: 4, Name: 'Dan' }, Grade: 70 },
  ],
};

const sampleB: ObjectAsKeyInput = {
  students: [
    { ID: 7, Name: 'Mae' },
    { ID: 8, Name: 'Lia' },
  ],
  grades: [
    { Student: { ID: 7, Name: 'Mae' }, Grade: 88 },
    { Student: { ID: 8, Name: 'Lia' }, Grade: 88 },
  ],
};

// Ungraded student, a real grade of 0, a repeated student, and a list order
// that differs from the grade-row order.
const sampleC: ObjectAsKeyInput = {
  students: [
    { ID: 6, Name: 'Ivy' },
    { ID: 9, Name: 'Kai' },
    { ID: 5, Name: 'Zed' },
    { ID: 6, Name: 'Ivy' },
  ],
  grades: [
    { Student: { ID: 5, Name: 'Zed' }, Grade: 0 },
    { Student: { ID: 6, Name: 'Ivy' }, Grade: 91 },
  ],
};

const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-hash-maps-object-as-key');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'oak1', label: '4 students, 3 grade rows', value: sampleA },
    { id: 'oak2', label: '2 students, both graded', value: sampleB },
    {
      id: 'oak3',
      label: 'ungraded Kai, Zed at 0, Ivy twice',
      value: sampleC,
      hint: 'Kai has no grade row, so no row. Zed’s real grade 0 is still a hit (test ok, not the value). Ivy is listed twice, so she gets a row each time, in list order: Ivy 91, Zed 0, Ivy 91.',
    },
  ] satisfies SampleInput<ObjectAsKeyInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as ObjectAsKeyState | undefined;
    return s?.done ? { ok: true, label: rowsLabel(s.result) } : { ok: false, label: 'no result' };
  },
};
