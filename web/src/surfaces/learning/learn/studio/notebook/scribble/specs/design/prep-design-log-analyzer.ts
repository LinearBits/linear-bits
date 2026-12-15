import type { GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: ingest "INFO wake up", "warn: dusty", "" (blank), "Info: drive",
 * "ERROR wheel", "info: photo", then report().
 * From the catalog solution — (TOTAL, jars) after each ingest:
 *   1 {INFO 1} · 2 {INFO 1, WARN 1} · 3 same · 4 {INFO 2, WARN 1} ·
 *   5 {INFO 2, WARN 1, ERROR 1} · 6 {INFO 3, WARN 1, ERROR 1}.
 * report() → {TOTAL 6, INFO 3, WARN 1, ERROR 1}.
 * Mistake (first word as written): 5 jars — INFO, warn:, Info:, ERROR, info:.
 */

const jars: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes: [
    { id: 'line', x: 50, y: 4 },
    { id: 'TOT', x: 8, y: 80 },
    { id: 'INFO', x: 36, y: 80 },
    { id: 'WARN', x: 64, y: 80 },
    { id: 'ERR', x: 92, y: 80 },
  ],
  edges: [
    { from: 'line', to: 'TOT' },
    { from: 'line', to: 'INFO' },
    { from: 'line', to: 'WARN' },
    { from: 'line', to: 'ERR' },
  ],
};

const names = { TOT: 'TOTAL', INFO: 'INFO', WARN: 'WARN', ERR: 'ERROR' } as const;
const colours = { TOT: 'teal', INFO: 'blue', WARN: 'orange', ERR: 'red' } as const;

type Jar = keyof typeof names;

/** Only the jars that exist so far get a name tag, a colour and a count. */
function shelf(counts: Partial<Record<Jar, number>>) {
  const shown = Object.keys(counts) as Jar[];
  const pick = <T>(all: Record<Jar, T>) =>
    Object.fromEntries(shown.map((jar) => [jar, all[jar]])) as Record<string, T>;
  return {
    hide: (['INFO', 'WARN', 'ERR'] as const).filter((jar) => counts[jar] === undefined),
    tags: pick(names),
    tones: pick(colours),
    counts: Object.fromEntries(shown.map((jar) => [jar, String(counts[jar])])),
  };
}

function ingest(n: number, counts: Partial<Record<Jar, number>>, into?: Jar) {
  const { hide, tags, tones, counts: labels } = shelf(counts);
  return {
    hide,
    tags,
    tones,
    labels: { line: `#${n}`, ...labels },
    nodes: { line: 'current' as const },
    edges: [
      { from: 'line', to: 'TOT', tone: 'teal' as const, style: 'bold' as const },
      ...(into ? [{ from: 'line', to: into, tone: colours[into], style: 'bold' as const }] : []),
    ],
  };
}

const full = shelf({ TOT: 6, INFO: 3, WARN: 1, ERR: 1 });

const spec: ScribbleSpec = {
  itemId: 'prep-design-log-analyzer',
  title: 'How the Log Analyzer works',
  kicker: 'A Mars rover’s diary scroll, messy level words, and tally jars',
  steps: [
    {
      id: 'story',
      label: 'The rover’s diary',
      title: 'A diary written one line at a time',
      tone: 'teal',
      body: [
        'A Mars rover keeps a diary called a **log**: one short line at a time. Each line starts with a **level** word: INFO (all fine), WARN (be careful) or ERROR (something broke).',
        'Mission control keeps asking: how many lines so far, and how many of each level?',
      ],
      note: 'The rover is messy: it writes INFO, Info: and info: for the same level.',
      scene: {
        kind: 'story',
        headline: 'Count the lines, and count each level',
        props: [
          { icon: 'robot', label: 'Rover', sub: 'writes lines', tone: 'teal' },
          {
            icon: 'scroll',
            label: 'The log',
            sub: 'one line at a time',
            tone: 'purple',
            badge: '6',
          },
          { icon: 'chart', label: 'Report', sub: 'TOTAL + each level', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'writes', tone: 'faint' },
          { from: 1, to: 2, label: 'count up', tone: 'faint', dashed: true },
        ],
        footer: 'Six lines today, and one of them is blank!',
      },
    },
    {
      id: 'buttons',
      label: 'Two buttons',
      title: 'Feed it lines, ask for a report',
      tone: 'blue',
      body: [
        '[[blue|ingest(line)]] feeds the analyzer one new line of the diary.',
        '[[green|report()]] answers with a small table: TOTAL (how many lines in all) and a count for every level it has seen so far.',
      ],
      note: 'newLogAnalyzer() makes a fresh analyzer that has counted nothing yet.',
      scene: {
        kind: 'cards',
        headline: 'One button per line, one to ask',
        cards: [
          {
            title: 'ingest(line)',
            lines: ['read one new line', 'count it in TOTAL', 'and under its level'],
            tone: 'blue',
            icon: 'scroll',
          },
          {
            title: 'report()',
            lines: ['TOTAL: every line', 'plus one count', 'for each level seen'],
            tone: 'green',
            icon: 'chart',
          },
        ],
        footer: 'A line’s level = its first word, cleaned up.',
      },
    },
    {
      id: 'slow-way',
      label: 'Re-read the scroll?',
      title: 'Don’t re-read the whole scroll',
      tone: 'pink',
      body: [
        'One way: keep every line, and on each report() read the whole scroll again from the top. A busy rover writes thousands of lines, and mission control asks often.',
        'Better: keep [[green|tally jars]]. Each new line drops a counter into the TOTAL jar and one into its level’s jar. A report reads the jars, not the scroll.',
      ],
      note: 'Once a line is counted, we never need it again.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to answer report()',
        cards: [
          {
            title: 'Re-read it all',
            lines: ['keep every line', 'each report() reads', 'the whole scroll again'],
            value: 'slow',
            tone: 'red',
            icon: 'scroll',
          },
          {
            title: 'Tally as you go',
            lines: ['each line: +1 in TOTAL', 'and +1 in its level jar', 'report() reads the jars'],
            value: 'quick',
            tone: 'green',
            icon: 'chart',
            wins: true,
          },
        ],
        footer: 'A jar appears the first time its level shows up.',
      },
    },
    {
      id: 'messy-words',
      label: 'Messy words',
      title: 'INFO, Info: and info: are one level',
      tone: 'orange',
      body: [
        'The classic mistake: use the first word **exactly as written**. Then INFO, Info: and info: land in three different jars, and INFO looks rare.',
        'Clean the word first: change it to CAPITALS, then take one colon off its end. All three become INFO.',
      ],
      note: 'Another classic slip: skipping a blank line. It has no level, but it still counts in TOTAL.',
      scene: {
        kind: 'cards',
        headline: 'Our six lines: how many level jars?',
        cards: [
          {
            title: 'As written',
            lines: ['INFO, Info:, info:', 'are 3 different jars', 'plus warn: and ERROR'],
            value: '5 jars',
            tone: 'red',
            icon: 'scroll',
          },
          {
            title: 'Clean it first',
            lines: ['make it CAPITALS', 'then drop one end colon', 'info: → INFO'],
            value: '3 jars',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
        footer: 'Three levels: INFO, WARN and ERROR.',
      },
    },
    {
      id: 'clean',
      label: 'Clean the word',
      title: 'Cleaning “Info: drive”',
      tone: 'purple',
      body: [
        'Here is line 4, one letter per box. The space splits it into **words**; only the [[orange|first word]] matters.',
        'Make that word CAPITALS, then take off one [[red|colon]] if it ends with one. What is left is the level.',
      ],
      note: 'Only one colon comes off: the rule removes a single trailing colon.',
      scene: {
        kind: 'array',
        headline: 'Line 4: “Info: drive”',
        showIndex: false,
        rows: [{ values: ['I', 'n', 'f', 'o', ':', '', 'd', 'r', 'i', 'v', 'e'] }],
        frames: [
          {
            hint: 'The space splits the line into two words. We only need the first: “Info:”.',
            marks: [
              { from: 0, to: 4, tone: 'orange', style: 'bracket' },
              { from: 6, to: 10, tone: 'faint', style: 'cross' },
            ],
            board: [{ label: 'first word', value: 'Info:', tone: 'orange' }],
          },
          {
            hint: 'Step 1: CAPITALS. “Info:” becomes “INFO:”.',
            values: [['I', 'N', 'F', 'O', ':', '', 'd', 'r', 'i', 'v', 'e']],
            marks: [
              { from: 0, to: 4, tone: 'orange', style: 'bracket' },
              { from: 6, to: 10, tone: 'faint', style: 'cross' },
            ],
            board: [{ label: 'word', value: 'INFO:', tone: 'orange' }],
          },
          {
            hint: 'Step 2: it ends with a colon, so take that colon off. The level is INFO.',
            marks: [
              { from: 0, to: 3, tone: 'blue', style: 'fill' },
              { from: 4, tone: 'red', style: 'cross' },
              { from: 6, to: 10, tone: 'faint', style: 'cross' },
            ],
            board: [{ label: 'level', value: 'INFO', tone: 'blue' }],
            say: { text: 'Info: → INFO: → INFO', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Six lines in',
      title: 'Six lines drop into the jars',
      tone: 'green',
      body: [
        'Press play. Each frame is one ingest. Every line drops a counter in the [[teal|TOTAL]] jar; a line with a level also drops one in that level’s jar.',
        'A jar appears the first time its level shows up: [[blue|INFO]], then [[orange|WARN]], then [[red|ERROR]]. The number inside a jar is its count.',
      ],
      note: 'The circle at the top is the line being counted, #1 to #6. Its arrows show which jars it drops into.',
      scene: {
        ...jars,
        headline: 'Tags name the jars; numbers are the counts',
        frames: [
          {
            hint: 'Line 1, “INFO wake up”: +1 in TOTAL. Level INFO: a new INFO jar gets 1.',
            ...ingest(1, { TOT: 1, INFO: 1 }, 'INFO'),
            board: [
              { label: 'call', value: 'ingest(line 1)', tone: 'blue' },
              { label: 'line 1', value: '"INFO wake up"' },
              { label: 'level', value: 'INFO', tone: 'blue' },
            ],
          },
          {
            hint: 'Line 2, “warn: dusty”: cleaned to WARN. A new WARN jar gets 1. TOTAL is 2.',
            ...ingest(2, { TOT: 2, INFO: 1, WARN: 1 }, 'WARN'),
            board: [
              { label: 'call', value: 'ingest(line 2)', tone: 'blue' },
              { label: 'line 2', value: '"warn: dusty"' },
              { label: 'level', value: 'WARN', tone: 'orange' },
            ],
          },
          {
            hint: 'Line 3 is blank: no words at all. TOTAL still goes up to 3, but no level jar.',
            ...ingest(3, { TOT: 3, INFO: 1, WARN: 1 }),
            board: [
              { label: 'call', value: 'ingest(line 3)', tone: 'blue' },
              { label: 'line 3', value: '"" (blank)' },
              { label: 'level', value: 'none' },
            ],
            say: { text: 'blank line: TOTAL only', tone: 'teal' },
          },
          {
            hint: 'Line 4, “Info: drive”: cleaned to INFO. Same jar as line 1: INFO is now 2.',
            ...ingest(4, { TOT: 4, INFO: 2, WARN: 1 }, 'INFO'),
            board: [
              { label: 'call', value: 'ingest(line 4)', tone: 'blue' },
              { label: 'line 4', value: '"Info: drive"' },
              { label: 'level', value: 'INFO', tone: 'blue' },
            ],
          },
          {
            hint: 'Line 5, “ERROR wheel”: a new ERROR jar gets 1. TOTAL is 5.',
            ...ingest(5, { TOT: 5, INFO: 2, WARN: 1, ERR: 1 }, 'ERR'),
            board: [
              { label: 'call', value: 'ingest(line 5)', tone: 'blue' },
              { label: 'line 5', value: '"ERROR wheel"' },
              { label: 'level', value: 'ERROR', tone: 'red' },
            ],
          },
          {
            hint: 'Line 6, “info: photo”: cleaned to INFO. INFO is now 3, and TOTAL is 6.',
            ...ingest(6, { TOT: 6, INFO: 3, WARN: 1, ERR: 1 }, 'INFO'),
            board: [
              { label: 'call', value: 'ingest(line 6)', tone: 'blue' },
              { label: 'line 6', value: '"info: photo"' },
              { label: 'level', value: 'INFO', tone: 'blue' },
            ],
          },
          {
            hint: 'report(): read the four jars. The scroll is not read again.',
            hide: ['line'],
            tags: full.tags,
            tones: full.tones,
            labels: full.counts,
            nodes: { TOT: 'done', INFO: 'done', WARN: 'done', ERR: 'done' },
            board: [
              { label: 'call', value: 'report()', tone: 'green' },
              { label: 'gives', value: '4 counts', tone: 'green' },
            ],
            say: { text: 'TOTAL 6 · INFO 3 · WARN 1 · ERROR 1', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The report',
      title: 'What report() says',
      tone: 'pink',
      body: [
        'TOTAL is 6: every line, blank ones too. INFO 3, WARN 1, ERROR 1.',
        'Check it: 3 + 1 + 1 = 5 lines with a level, plus 1 blank line, makes 6.',
      ],
      note: 'report() → TOTAL 6, INFO 3, WARN 1, ERROR 1.',
      scene: {
        ...jars,
        headline: 'The jars after six lines',
        frames: [
          {
            hint: '3 + 1 + 1 = 5 lines had a level. Add the blank line: TOTAL 6.',
            hide: ['line'],
            tags: full.tags,
            tones: full.tones,
            labels: full.counts,
            nodes: { TOT: 'done', INFO: 'done', WARN: 'done', ERR: 'done' },
            board: [
              { label: 'TOTAL', value: '6', tone: 'teal' },
              { label: 'INFO', value: '3', tone: 'blue' },
              { label: 'WARN', value: '1', tone: 'orange' },
              { label: 'ERROR', value: '1', tone: 'red' },
            ],
          },
        ],
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'The TOTAL jar is a number, and the level jars are a Go map from a level word to its count. A map makes a new jar the first time a level is counted.',
      ],
      note: 'strings.Fields splits at spaces and gives nothing for a blank line.',
      scene: {
        kind: 'code',
        code: 'import (\n\t"strings"\n)\n\ntype logSummary struct {\n\tTotal   int\n\tByLevel map[string]int\n}\n\nfunc newLogAnalyzer() *logSummary {\n\treturn &logSummary{ByLevel: map[string]int{}}\n}\n\nfunc (la *logSummary) ingest(line string) {\n\tla.Total++\n\tfields := strings.Fields(line)\n\tif len(fields) == 0 {\n\t\treturn\n\t}\n\tlevel := strings.ToUpper(fields[0])\n\tif strings.HasSuffix(level, ":") {\n\t\tlevel = strings.TrimSuffix(level, ":")\n\t}\n\tla.ByLevel[level]++\n}\n\nfunc (la *logSummary) report() map[string]int {\n\tout := map[string]int{"TOTAL": la.Total}\n\tfor k, v := range la.ByLevel {\n\t\tout[k] = v\n\t}\n\treturn out\n}\n',
        notes: [
          {
            match: 'Total   int',
            note: 'the TOTAL jar',
            tone: 'teal',
            role: 'setup',
            why: 'Counts every line, blank or not.',
          },
          {
            match: 'ByLevel map[string]int',
            note: 'one jar per level word',
            tone: 'blue',
            role: 'setup',
            why: 'A map grows a new jar the first time a level shows up.',
          },
          {
            match: 'return &logSummary{ByLevel: map[string]int{}}',
            note: 'fresh analyzer: no level jars yet',
            tone: 'purple',
            role: 'result',
            why: 'The map must exist before ingest can add to it.',
          },
          {
            match: 'la.Total++',
            note: 'every line counts, even a blank one',
            tone: 'teal',
            role: 'update',
            why: 'Counted before the blank check, so the empty line 3 still makes TOTAL 3.',
          },
          {
            match: 'fields := strings.Fields(line)',
            note: 'split the line into words',
            tone: 'orange',
            role: 'setup',
            why: 'Fields skips extra spaces, so the first word is always the level.',
          },
          {
            match: 'if len(fields) == 0 {',
            note: 'blank line: no words, no level',
            tone: 'red',
            role: 'guard',
            why: 'A blank line has no first word to read.',
          },
          {
            match: 'return',
            note: 'stop: nothing to sort into a jar',
            tone: 'red',
            role: 'guard',
            why: 'TOTAL already went up, so we are done with this line.',
          },
          {
            match: 'level := strings.ToUpper(fields[0])',
            note: 'first word, in CAPITALS',
            tone: 'orange',
            role: 'update',
            why: 'INFO, Info: and info: must land in one jar, so case is wiped out.',
          },
          {
            match: 'if strings.HasSuffix(level, ":") {',
            note: 'ends with a colon?',
            tone: 'red',
            role: 'compare',
            why: '“Info:” and “INFO” are the same level once the colon goes.',
          },
          {
            match: 'level = strings.TrimSuffix(level, ":")',
            note: 'take that one colon off',
            tone: 'red',
            role: 'update',
            why: 'INFO: becomes INFO, joining the jar from line 1.',
          },
          {
            match: 'la.ByLevel[level]++',
            note: 'one more in its level’s jar',
            tone: 'blue',
            role: 'update',
            why: 'After six lines: INFO 3, WARN 1, ERROR 1.',
          },
          {
            match: 'out := map[string]int{"TOTAL": la.Total}',
            note: 'the report starts with TOTAL',
            tone: 'green',
            role: 'setup',
            why: 'A fresh map, so the caller can never change our jars by accident.',
          },
          {
            match: 'for k, v := range la.ByLevel {',
            note: 'then copies every level jar',
            tone: 'green',
            role: 'loop',
            why: 'The jars are read, not the scroll — report never re-reads old lines.',
          },
          {
            match: 'out[k] = v',
            note: 'one level’s count',
            tone: 'green',
            role: 'store',
            why: 'Copies INFO 3, WARN 1, ERROR 1 into the report.',
          },
          {
            match: 'return out',
            note: 'TOTAL 6, INFO 3, WARN 1, ERROR 1',
            tone: 'green',
            role: 'result',
            why: 'The whole summary from running jars.',
          },
        ],
        cost: {
          time: 'ingest O(line length); report copies the jars → O(levels)',
          space: 'one jar per different level → O(distinct levels)',
        },
      },
    },
  ],
};

export default spec;
