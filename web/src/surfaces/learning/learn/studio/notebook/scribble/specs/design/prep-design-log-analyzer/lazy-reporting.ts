import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): ingest "INFO wake up", "warn: dusty", "" (blank),
 * "Info: drive", "ERROR wheel", "info: photo", then report().
 * From the lazy-reporting Go, instrumented: every ingest only appends (lines = 1 … 6).
 * report(): TOTAL = len(lines) = 6 first, then one pass over the scroll —
 *   #1 INFO → {INFO 1} · #2 warn: → warn → WARN {WARN 1} · #3 blank, skipped ·
 *   #4 Info: → Info → INFO {INFO 2} · #5 ERROR {ERROR 1} · #6 info: → info → INFO {INFO 3}.
 * report() → {TOTAL 6, INFO 3, WARN 1, ERROR 1}. The colon comes off BEFORE the capitals.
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

/** report() reading line n of the scroll: TOTAL is already 6, only a level jar can grow. */
function read(
  n: number,
  counts: Partial<Record<Jar, number>>,
  into?: Jar,
): Pick<GraphFrame, 'hide' | 'tags' | 'tones' | 'labels' | 'nodes' | 'edges'> {
  const { hide, tags, tones, counts: labels } = shelf(counts);
  return {
    hide,
    tags,
    tones,
    labels: { line: `#${n}`, ...labels },
    nodes: { line: 'current' },
    edges: into ? [{ from: 'line', to: into, tone: colours[into], style: 'bold' }] : [],
  };
}

const full = shelf({ TOT: 6, INFO: 3, WARN: 1, ERR: 1 });

const _ = '';

const spec: ScribbleSpec = {
  itemId: 'prep-design-log-analyzer',
  solution: {
    approachId: 'lazy-reporting',
    label: 'Lazy reporting',
    file: 'variants/lazy-reporting.go',
  },
  title: 'Log Analyzer by counting later',
  kicker: 'Keep the rover’s diary scroll as it is, and count it only when asked',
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
        footer: 'This time: keep every line, count only when asked.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Count now, or count later?',
      tone: 'pink',
      body: [
        'The main way keeps [[blue|tally jars]]: every [[blue|ingest(line)]] drops a counter into the TOTAL jar and its level’s jar, so [[green|report()]] just reads the jars.',
        'This way is **lazy**: ingest only puts the line on the scroll, unread. report() reads the whole scroll from the top and counts it right then.',
        'Ingest becomes one tiny write, but every report re-reads every letter, and the scroll keeps every line forever.',
      ],
      note: 'Lazy wins when lines pour in and reports are rare. Tally jars win when reports come often.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to answer report()',
        cards: [
          {
            title: 'Tally as you go',
            lines: ['each line: +1 in its jars', 'report() reads the jars', 'the main way'],
            value: 'fast report',
            tone: 'blue',
            icon: 'chart',
          },
          {
            title: 'Lazy reporting',
            lines: [
              'ingest: just keep the line',
              'report(): read every line',
              'and count from scratch',
            ],
            value: 'fast ingest',
            tone: 'green',
            icon: 'scroll',
            wins: true,
          },
        ],
        footer: 'Here we follow the lazy way.',
      },
    },
    {
      id: 'key-idea',
      label: 'Write now, count later',
      title: 'Two buttons, two very different jobs',
      tone: 'orange',
      body: [
        '[[blue|ingest(line)]] does almost nothing: it puts the line at the end of the scroll, exactly as written. No reading, no counting.',
        '[[green|report()]] does all the work: TOTAL is how many lines the scroll holds, then it reads each line and counts its level in a fresh set of jars.',
      ],
      note: 'The analyzer keeps no jars of its own: the next report() builds new ones and counts again from line 1.',
      scene: {
        kind: 'cards',
        headline: 'All the counting moves into report()',
        cards: [
          {
            title: 'ingest(line)',
            lines: ['add it to the scroll’s end', 'read nothing', 'count nothing'],
            value: '1 write',
            tone: 'blue',
            icon: 'scroll',
          },
          {
            title: 'report()',
            lines: [
              'TOTAL = lines on the scroll',
              'read each line from the top',
              'count its level',
            ],
            value: 'every line',
            tone: 'green',
            icon: 'chart',
          },
        ],
        footer: 'A level jar appears the first time report() meets it.',
      },
    },
    {
      id: 'ingest',
      label: 'Six lines in',
      title: 'Six lines go onto the scroll',
      tone: 'blue',
      body: [
        'Press play. Each frame is one press of ingest. The line goes into the next box of the scroll, word for word, messy colons and all.',
        'Even the blank line gets a box: it is a line too, and TOTAL will count it.',
      ],
      note: 'Box #4 holds the whole line “Info: drive”, not a cleaned-up level.',
      scene: {
        kind: 'array',
        headline: 'The scroll: one box per line',
        rows: [{ label: 'scroll', values: [_, _, _, _, _, _] }],
        frames: [
          {
            hint: 'newLogAnalyzer() starts with an empty scroll. Nothing counted, no jars.',
            board: [
              { label: 'call', value: 'newLogAnalyzer()', tone: 'purple' },
              { label: 'gives', value: 'an empty scroll', tone: 'purple' },
            ],
          },
          {
            hint: 'Line 1, “INFO wake up”, goes into box 0. Nothing is read.',
            values: [['#1', _, _, _, _, _]],
            marks: [{ from: 0, tone: 'blue', style: 'ring' }],
            board: [
              { label: 'call', value: 'ingest(line 1)', tone: 'blue' },
              { label: 'kept', value: '"INFO wake up"' },
            ],
          },
          {
            hint: 'Line 2, “warn: dusty”, goes into box 1, colon and all.',
            values: [['#1', '#2', _, _, _, _]],
            marks: [{ from: 1, tone: 'blue', style: 'ring' }],
            board: [
              { label: 'call', value: 'ingest(line 2)', tone: 'blue' },
              { label: 'kept', value: '"warn: dusty"' },
            ],
          },
          {
            hint: 'Line 3 is blank. It still gets box 2: a blank line is still a line.',
            values: [['#1', '#2', '#3', _, _, _]],
            marks: [{ from: 2, tone: 'blue', style: 'ring' }],
            board: [
              { label: 'call', value: 'ingest(line 3)', tone: 'blue' },
              { label: 'kept', value: '"" (blank)' },
            ],
          },
          {
            hint: 'Line 4, “Info: drive”, goes into box 3.',
            values: [['#1', '#2', '#3', '#4', _, _]],
            marks: [{ from: 3, tone: 'blue', style: 'ring' }],
            board: [
              { label: 'call', value: 'ingest(line 4)', tone: 'blue' },
              { label: 'kept', value: '"Info: drive"' },
            ],
          },
          {
            hint: 'Line 5, “ERROR wheel”, goes into box 4.',
            values: [['#1', '#2', '#3', '#4', '#5', _]],
            marks: [{ from: 4, tone: 'blue', style: 'ring' }],
            board: [
              { label: 'call', value: 'ingest(line 5)', tone: 'blue' },
              { label: 'kept', value: '"ERROR wheel"' },
            ],
          },
          {
            hint: 'Line 6, “info: photo”, goes into box 5. Six lines kept, zero counted.',
            values: [['#1', '#2', '#3', '#4', '#5', '#6']],
            marks: [{ from: 5, tone: 'blue', style: 'ring' }],
            board: [
              { label: 'call', value: 'ingest(line 6)', tone: 'blue' },
              { label: 'kept', value: '"info: photo"' },
            ],
            say: { text: 'six quick writes, no counting yet', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'clean',
      label: 'Clean the word',
      title: 'Cleaning “Info: drive”',
      tone: 'purple',
      body: [
        'When report() reads a line, the space splits it into **words**; only the [[orange|first word]] matters.',
        'This code first takes off one [[red|colon]] if the word ends with one, and then makes it CAPITALS. What is left is the level.',
      ],
      note: 'Colon first or capitals first gives the same level: a colon has no capital.',
      scene: {
        kind: 'array',
        headline: 'Line 4: “Info: drive”',
        showIndex: false,
        rows: [{ values: ['I', 'n', 'f', 'o', ':', _, 'd', 'r', 'i', 'v', 'e'] }],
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
            hint: 'Step 1: it ends with a colon, so take that one colon off. “Info:” becomes “Info”.',
            values: [['I', 'n', 'f', 'o', _, _, 'd', 'r', 'i', 'v', 'e']],
            marks: [
              { from: 0, to: 3, tone: 'orange', style: 'bracket' },
              { from: 6, to: 10, tone: 'faint', style: 'cross' },
            ],
            board: [{ label: 'word', value: 'Info', tone: 'orange' }],
          },
          {
            hint: 'Step 2: CAPITALS. “Info” becomes “INFO”. The level is INFO.',
            values: [['I', 'N', 'F', 'O', _, _, 'd', 'r', 'i', 'v', 'e']],
            marks: [
              { from: 0, to: 3, tone: 'blue', style: 'fill' },
              { from: 6, to: 10, tone: 'faint', style: 'cross' },
            ],
            board: [{ label: 'level', value: 'INFO', tone: 'blue' }],
            say: { text: 'Info: → Info → INFO', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'report',
      label: 'Read the scroll',
      title: 'report() reads all six lines',
      tone: 'green',
      body: [
        'Now mission control presses report(). First, [[teal|TOTAL]] is simply how many lines the scroll holds: 6. Then the circle at the top reads the lines #1 to #6, one by one.',
        'Each line with a level drops a counter into its jar. A jar appears the first time its level shows up: [[blue|INFO]], [[orange|WARN]], then [[red|ERROR]].',
      ],
      note: 'No line touches the TOTAL jar here: TOTAL came from counting the boxes on the scroll.',
      scene: {
        ...jars,
        headline: 'Tags name the jars; numbers are the counts',
        frames: [
          {
            hint: 'report() starts: the scroll holds 6 lines, so TOTAL is 6. No level jars yet.',
            hide: ['line', 'INFO', 'WARN', 'ERR'],
            tags: { TOT: 'TOTAL' },
            tones: { TOT: 'teal' },
            labels: { TOT: '6' },
            nodes: { TOT: 'done' },
            board: [
              { label: 'call', value: 'report()', tone: 'green' },
              { label: 'TOTAL', value: '6 lines kept', tone: 'teal' },
            ],
          },
          {
            hint: 'Read line 1, “INFO wake up”: level INFO. A new INFO jar gets 1.',
            ...read(1, { TOT: 6, INFO: 1 }, 'INFO'),
            board: [
              { label: 'call', value: 'report()', tone: 'green' },
              { label: 'reading', value: '"INFO wake up"' },
              { label: 'level', value: 'INFO', tone: 'blue' },
            ],
          },
          {
            hint: 'Read line 2, “warn: dusty”: warn: → warn → WARN. A new WARN jar gets 1.',
            ...read(2, { TOT: 6, INFO: 1, WARN: 1 }, 'WARN'),
            board: [
              { label: 'call', value: 'report()', tone: 'green' },
              { label: 'reading', value: '"warn: dusty"' },
              { label: 'level', value: 'WARN', tone: 'orange' },
            ],
          },
          {
            hint: 'Read line 3: blank, no words, no level. Skip it. (TOTAL already counted it.)',
            ...read(3, { TOT: 6, INFO: 1, WARN: 1 }),
            board: [
              { label: 'call', value: 'report()', tone: 'green' },
              { label: 'reading', value: '"" (blank)' },
              { label: 'level', value: 'none' },
            ],
            say: { text: 'blank line: skip, no jar', tone: 'teal' },
          },
          {
            hint: 'Read line 4, “Info: drive”: cleaned to INFO. INFO is now 2.',
            ...read(4, { TOT: 6, INFO: 2, WARN: 1 }, 'INFO'),
            board: [
              { label: 'call', value: 'report()', tone: 'green' },
              { label: 'reading', value: '"Info: drive"' },
              { label: 'level', value: 'INFO', tone: 'blue' },
            ],
          },
          {
            hint: 'Read line 5, “ERROR wheel”: a new ERROR jar gets 1.',
            ...read(5, { TOT: 6, INFO: 2, WARN: 1, ERR: 1 }, 'ERR'),
            board: [
              { label: 'call', value: 'report()', tone: 'green' },
              { label: 'reading', value: '"ERROR wheel"' },
              { label: 'level', value: 'ERROR', tone: 'red' },
            ],
          },
          {
            hint: 'Read line 6, “info: photo”: info: → info → INFO. INFO is now 3.',
            ...read(6, { TOT: 6, INFO: 3, WARN: 1, ERR: 1 }, 'INFO'),
            board: [
              { label: 'call', value: 'report()', tone: 'green' },
              { label: 'reading', value: '"info: photo"' },
              { label: 'level', value: 'INFO', tone: 'blue' },
            ],
          },
          {
            hint: 'End of the scroll. report() hands back the four jars it just filled.',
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
        'TOTAL is 6: every line on the scroll, the blank one too. INFO 3, WARN 1, ERROR 1.',
        'Check it: 3 + 1 + 1 = 5 lines with a level, plus 1 blank line, makes 6. Exactly what the tally jars of the main way would say.',
      ],
      note: 'report() → TOTAL 6, INFO 3, WARN 1, ERROR 1.',
      scene: {
        ...jars,
        headline: 'The jars report() built',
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
      id: 'cost',
      label: 'The price',
      title: 'Every report reads the whole scroll',
      tone: 'red',
      body: [
        'ingest stays one quick write, however long the scroll gets. But nothing is remembered between reports, so each report() reads **every** line again.',
        'A rover that writes a million lines and gets asked ten times means ten million line reads. The tally jars would answer each ask in a moment.',
      ],
      note: 'The scroll also keeps every letter ever written. The tally jars keep only a few numbers.',
      scene: {
        kind: 'growth',
        headline: 'Lines on the scroll → lines one report reads',
        rows: [
          { left: '6 lines', right: 'reads 6 lines' },
          { left: '1,000 lines', right: 'reads 1,000 lines' },
          { left: '1 million', right: 'reads 1 million' },
        ],
        mood: 'worried',
        footer: 'And the next report() reads them all again.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'The scroll is a slice of strings. ingest appends to it; report builds a brand-new map of jars, puts TOTAL in first, then reads the scroll line by line.',
      ],
      note: 'strings.Fields splits at spaces and gives nothing for a blank line.',
      scene: {
        kind: 'code',
        code: 'package main\n\nimport "strings"\n\ntype logSummary struct {\n\tlines []string\n}\n\nfunc newLogAnalyzer() *logSummary {\n\treturn &logSummary{}\n}\n\nfunc (la *logSummary) ingest(line string) {\n\tla.lines = append(la.lines, line)\n}\n\nfunc (la *logSummary) report() map[string]int {\n\treport := map[string]int{"TOTAL": len(la.lines)}\n\tfor _, line := range la.lines {\n\t\tfields := strings.Fields(line)\n\t\tif len(fields) == 0 {\n\t\t\tcontinue\n\t\t}\n\t\tlevel := strings.ToUpper(strings.TrimSuffix(fields[0], ":"))\n\t\treport[level]++\n\t}\n\treturn report\n}',
        notes: [
          {
            match: 'lines []string',
            note: 'the scroll: every line, as written',
            tone: 'purple',
            role: 'setup',
            why: 'Keeping raw lines means ingest does no work, but the scroll grows forever and must be re-read.',
          },
          {
            match: 'return &logSummary{}',
            note: 'a fresh analyzer: an empty scroll',
            tone: 'purple',
            role: 'result',
            why: 'No jars to set up — counting only happens when report is pressed.',
          },
          {
            match: 'la.lines = append(la.lines, line)',
            note: 'ingest only keeps the line',
            tone: 'blue',
            role: 'push',
            why: 'One tiny write per line, unlike the main way, which also drops counters into jars.',
          },
          {
            match: 'report := map[string]int{"TOTAL": len(la.lines)}',
            note: 'TOTAL = how many lines are kept',
            tone: 'teal',
            role: 'setup',
            why: "Every line counts toward TOTAL, blank ones too, so the scroll's length is the answer: 6.",
          },
          {
            match: 'for _, line := range la.lines {',
            note: 'read the scroll from the top',
            tone: 'green',
            role: 'loop',
            why: 'Nothing is remembered between reports, so every report reads every line again.',
          },
          {
            match: 'fields := strings.Fields(line)',
            note: 'split the line into words',
            tone: 'orange',
            role: 'setup',
            why: 'Only the first word holds the level, and Fields ignores extra spaces.',
          },
          {
            match: 'if len(fields) == 0 {',
            note: 'blank line: no level, skip it',
            tone: 'red',
            role: 'guard',
            why: 'A blank line has no first word, so it adds to TOTAL but to no level jar.',
          },
          {
            match: 'continue',
            note: 'next line',
            tone: 'red',
            role: 'move',
            why: 'Nothing to count for this line.',
          },
          {
            match: 'level := strings.ToUpper(strings.TrimSuffix(fields[0], ":"))',
            note: 'drop one end colon, then CAPITALS',
            tone: 'orange',
            role: 'update',
            why: '"Info:" and "INFO" are the same level, so messy spellings are cleaned before counting.',
          },
          {
            match: 'report[level]++',
            note: "one more in its level's jar",
            tone: 'blue',
            role: 'update',
            why: "A missing jar reads as 0, so a level's jar appears the first time it shows up.",
          },
          {
            match: 'return report',
            note: 'jars built fresh for this report',
            tone: 'green',
            role: 'result',
            why: 'TOTAL 6, INFO 3, WARN 1, ERROR 1 — the same as the tally jars, just counted late.',
          },
        ],
        cost: {
          time: 'ingest O(1); report reads all C letters → O(C)',
          space: 'every line is kept, letter for letter → O(C)',
        },
      },
    },
  ],
};

export default spec;
