import { describe, expect, it } from 'vitest';
import { defineCourseToolkit, validateCourseToolkit } from './courseToolkit.js';
import {
  compilePackStudySuite,
  formatAnkiTsv,
  formatCheatSheetMarkdown,
  formatGlossaryMarkdown,
} from '../../course/course-study-compiler.mjs';
import { buildStudySuitePages } from '../../course/course-study-pages.mjs';
import { reviewPages } from '../../course/course-review-site.mjs';

const sampleToolkit = defineCourseToolkit({
  schema: 1,
  courseId: 'demo-course',
  title: 'Demo Workbench',
  subtitle: 'Interactive domain simulators.',
  decisionTree: {
    id: 'demo-tree',
    title: 'Choose a Pattern',
    summary: 'Walk the constraints.',
    rootId: 'start',
    nodes: {
      start: {
        prompt: 'Is input sorted?',
        options: [
          {
            label: 'Yes',
            result: {
              title: 'Binary Search',
              recommendation: 'Shrink a monotonic predicate in O(log N).',
              complexity: 'O(log N)',
            },
          },
          {
            label: 'No',
            result: {
              title: 'Hash Map',
              recommendation: 'Trade O(N) memory for O(1) lookup.',
              complexity: 'O(N)',
            },
          },
        ],
      },
    },
  },
  calculators: [
    {
      id: 'budget',
      title: 'Complexity Budget',
      summary: 'Test N against Big-O.',
      preset: 'complexity-budget',
      inputs: [
        { id: 'logN', label: 'log10(N)', kind: 'range', min: 1, max: 7, step: 1, defaultValue: 5 },
      ],
    },
  ],
  comparisonMatrices: [
    {
      id: 'matrix',
      title: 'Lookup Matrix',
      summary: 'Compare structures.',
      columns: ['Avg Lookup', 'Space'],
      rows: [
        {
          name: 'HashMap',
          category: 'Hashing',
          values: ['O(1)', 'O(N)'],
          takeaway: 'Fastest point lookup.',
        },
      ],
    },
  ],
  idiomTranslators: [
    {
      id: 'idioms',
      title: 'Idiom Comparator',
      summary: 'Before vs after.',
      beforeLabel: 'Naive',
      afterLabel: 'Idiomatic',
      pairs: [
        {
          id: 'p1',
          title: 'Counting',
          category: 'Maps',
          beforeCode: 'if k in d: d[k]+=1',
          afterCode: 'd[k] = d.get(k, 0) + 1',
          whyItMatters: 'Single lookup expression.',
        },
      ],
    },
  ],
  memoryInspectors: [
    {
      id: 'mem',
      title: 'Memory Tracer',
      summary: 'Stack and heap.',
      scenarios: [
        {
          id: 's1',
          title: 'Alias slice',
          code: 'b := a[:2]',
          steps: [
            {
              label: 'Slice header',
              explanation: 'Shares backing array.',
              stack: [{ name: 'b', value: 'len=2,cap=4', targetId: 'arr0' }],
              heap: [
                {
                  id: 'arr0',
                  kind: 'array',
                  fields: [{ label: '[0]', value: '10', highlight: true }],
                },
              ],
            },
          ],
        },
      ],
    },
  ],
  refactorClinics: [
    {
      id: 'clinic',
      title: 'Bug Clinic',
      summary: 'Fix common traps.',
      drills: [
        {
          id: 'd1',
          title: 'Off by one',
          category: 'Bounds',
          buggyCode: 'while l < r:',
          symptom: 'Misses single element.',
          prompt: 'Which loop guard checks the final candidate?',
          choices: [
            { label: 'while l <= r:', correct: true, feedback: 'Includes single-element range.' },
            { label: 'while l < r - 1:', feedback: 'Skips two-element candidates.' },
          ],
        },
      ],
    },
  ],
  referenceDecks: [
    {
      id: 'ref',
      title: 'Core Templates',
      summary: 'Reusable patterns.',
      cards: [
        {
          id: 'c1',
          category: 'Search',
          title: 'Lower Bound',
          complexity: 'O(log N)',
          rules: ['Keep [lo, hi) half-open.'],
        },
      ],
    },
  ],
  realWorldScenarios: [
    {
      id: 'rw1',
      title: 'Log Timestamp Seek',
      system: 'Observability Store',
      domain: 'Storage',
      problem: 'Find first event >= timestamp across 10M index entries.',
      courseConcept: 'Lower-bound binary search',
      architectureMove: 'Binary search sparse block offsets before sequential scan.',
      metrics: ['24 comparisons max', '<1ms p99'],
    },
  ],
});

describe('CourseToolkit & Study Suite Compiler', () => {
  it('validates a complete CourseToolkit cleanly', () => {
    expect(validateCourseToolkit(sampleToolkit)).toEqual({ ok: true, errors: [] });
  });

  it('compiles flashcards, glossary, cheat sheets,Anki TSV, and all study pages with valid links', () => {
    const course = { id: 'demo-course', title: 'Demo Course', summary: 'Learn core shapes.' };
    const chapters = [
      {
        id: 'ch-one',
        title: 'Chapter One',
        summary: 'First chapter.',
        lessons: [
          {
            id: 'lesson-one',
            title: 'Lesson One',
            summary: 'Understand invariants.',
            estimatedMinutes: 10,
            blocks: [
              { kind: 'prose', text: 'Intro paragraph.' },
              {
                kind: 'code',
                lang: 'python',
                code: 'print(42)\n',
                run: { stdin: '', expectedStdout: '42\n', challenge: 'Change 42 to 99.' },
              },
              { kind: 'keyPoints', points: ['Keep bounds half-open.'] },
            ],
            book: {
              definition: { keyword: 'Half-open range', examples: ['[lo, hi)'] },
              anatomy: {
                title: 'Anatomy',
                caption: 'Core line',
                lines: [{ code: 'print(42)', note: 'Outputs 42' }],
              },
              comic: {
                title: 'Bounds trap',
                panels: [
                  {
                    speaker: 'a',
                    mood: 'worried',
                    bubble: 'Infinite loop!',
                    code: 'lo = mid',
                    output: 'hang',
                  },
                  {
                    speaker: 'b',
                    mood: 'happy',
                    bubble: 'Advance past mid.',
                    code: 'lo = mid + 1',
                    output: 'ok',
                  },
                ],
              },
              quiz: [
                {
                  prompt: 'What shrinks lo?',
                  choices: ['mid + 1', 'mid - 1', 'lo'],
                  answerIndex: 0,
                  explanation: 'Excludes tested mid.',
                },
              ],
            },
          },
        ],
        problems: [],
        checkpoints: [
          {
            id: 'ch-one-check',
            title: 'Chapter One Check',
            passPct: 80,
            questions: [
              {
                id: 'q1',
                prompt: 'Pick O(log N)',
                explain: 'Halves search space.',
                choices: [
                  { label: 'Binary search', correct: true },
                  { label: 'Linear scan', correct: false },
                ],
              },
            ],
          },
        ],
      },
    ];

    const study = compilePackStudySuite({
      course,
      chapters,
      pack: { id: 'demo', problems: [] },
      practice: [],
      toolkit: sampleToolkit,
    });

    expect(study.stats.flashcards).toBeGreaterThanOrEqual(4);
    expect(study.stats.glossaryTerms).toBeGreaterThanOrEqual(2);
    expect(study.stats.bugDrills).toBe(1);
    expect(study.stats.labs).toBe(1);
    expect(study.stats.toolkitTools).toBe(8);
    expect(formatCheatSheetMarkdown(study)).toContain('Half-open range');
    expect(formatGlossaryMarkdown(study)).toContain('Lower Bound');
    expect(formatAnkiTsv(study)).toContain('#deck:Demo Course');

    const suitePages = buildStudySuitePages(study);
    expect([...suitePages.keys()]).toEqual([
      'roadmap.html',
      'flashcards.html',
      'exam.html',
      'cheatsheet.html',
      'glossary.html',
      'bugs.html',
      'labs.html',
      'workbench.html',
    ]);

    const allPages = reviewPages({
      course,
      chapters,
      navigation: { summary: 'Summary', accent: { c1: '#2563eb', c2: '#0ea5e9' } },
      appOrigin: 'https://linearbits.com',
      pack: { id: 'demo', problems: [] },
      practice: [],
      references: {},
      toolkit: sampleToolkit,
      stats: '1 lesson',
      math: undefined,
      mathAssets: {},
    });
    expect(allPages.has('workbench.html')).toBe(true);
    expect(allPages.has('assets/course-data.js')).toBe(true);
  });
});
