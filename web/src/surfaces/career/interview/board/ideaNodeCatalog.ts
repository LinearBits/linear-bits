/**
 * The single catalog of things a person can add to the Ideas board. The left
 * dock (Basics + Business panels), component search, the radial add menu and
 * drag-and-drop all read from here, so a new card type is added once and
 * shows up everywhere.
 *
 * Every category belongs to a family: `basics` are the canvas primitives
 * (notes, documents, code, sketches, images, sections, flowchart shapes);
 * `business` are the cards that know the product (problems, rooms, algorithm
 * visualisers, metrics, decisions, interview notes).
 */
import { safeLocal } from '@/lib/persistence/safeStorage';
import type { LucideIcon } from 'lucide-react';
import {
  AppWindowIcon,
  BookOpenTextIcon,
  BoxesIcon,
  BrainIcon,
  ChartColumnIcon,
  ChartLineIcon,
  ClapperboardIcon,
  ClipboardCheckIcon,
  CompassIcon,
  CornerDownRightIcon,
  DatabaseIcon,
  DiamondIcon,
  DoorOpenIcon,
  FileInputIcon,
  FileTextIcon,
  FlagIcon,
  GaugeIcon,
  GitBranchIcon,
  GraduationCapIcon,
  HelpCircleIcon,
  ImageIcon as ImageIcon,
  LayersIcon,
  LayoutGridIcon,
  LightbulbIcon,
  ListTodoIcon,
  MessageCircleQuestionIcon,
  MessagesSquareIcon,
  NotebookPenIcon,
  NetworkIcon,
  Code2Icon,
  PenToolIcon,
  PillIcon,
  RadioIcon,
  ScaleIcon,
  ShapesIcon,
  ShieldCheckIcon,
  SignpostIcon,
  SlidersHorizontalIcon,
  StickyNoteIcon,
  SwordsIcon,
  TableIcon,
  TargetIcon,
  ThumbsUpIcon,
} from 'lucide-react';
import type { IdeaNotePreset } from './ideaBoardDocument';
import { INTERVIEW_PANELS } from './ideaInterviewPanels';
import { TOOLKIT_CATALOG, type ToolkitToolId } from '../toolkit/toolkitCatalog';

type IdeaCatalogCategoryId =
  | 'basics'
  | 'shapes'
  | 'learning'
  | 'algorithms'
  | 'measure'
  | 'decide'
  | 'interview'
  | 'tools'
  | 'video';

export type IdeaCatalogFamily = 'basics' | 'business';

export interface IdeaCatalogCategory {
  id: IdeaCatalogCategoryId;
  label: string;
  icon: LucideIcon;
  family: IdeaCatalogFamily;
}

type IdeaCatalogAction =
  | { type: 'note'; preset: IdeaNotePreset }
  | { type: 'section' }
  | { type: 'library'; tab: 'problem' | 'room' | 'simulator' | 'app' }
  /** A Session Toolkit tool: pinned to the board's tool rail, never a card. */
  | { type: 'tool'; tool: ToolkitToolId };

export interface IdeaCatalogItem {
  id: string;
  label: string;
  description: string;
  icon: LucideIcon;
  category: IdeaCatalogCategoryId;
  keywords: readonly string[];
  action: IdeaCatalogAction;
}

export const IDEA_CATALOG_CATEGORIES: readonly IdeaCatalogCategory[] = [
  { id: 'basics', label: 'Basics', icon: StickyNoteIcon, family: 'basics' },
  { id: 'shapes', label: 'Shapes', icon: ShapesIcon, family: 'basics' },
  { id: 'learning', label: 'Learning', icon: GraduationCapIcon, family: 'business' },
  { id: 'algorithms', label: 'Algorithms', icon: GitBranchIcon, family: 'business' },
  { id: 'measure', label: 'Measure', icon: ChartColumnIcon, family: 'business' },
  { id: 'decide', label: 'Decide', icon: SignpostIcon, family: 'business' },
  { id: 'interview', label: 'Interview', icon: MessagesSquareIcon, family: 'business' },
  { id: 'tools', label: 'Session tools', icon: RadioIcon, family: 'business' },
  { id: 'video', label: 'Video Creatives', icon: ClapperboardIcon, family: 'business' },
];

function note(
  id: string,
  label: string,
  category: IdeaCatalogCategoryId,
  icon: LucideIcon,
  description: string,
  keywords: string[],
  preset: IdeaNotePreset,
): IdeaCatalogItem {
  return { id, label, description, icon, category, keywords, action: { type: 'note', preset } };
}

const BEAT_SHEET_BLOCKS_JSON = JSON.stringify([
  { id: 'beat-h1', type: 'heading-2', content: '1. Hook (0:00–0:30)', props: {} },
  {
    id: 'beat-p1',
    type: 'paragraph',
    content: 'State the core promise and why it matters right now.',
    props: {},
  },
  { id: 'beat-h2', type: 'heading-2', content: '2. Problem & Setup', props: {} },
  {
    id: 'beat-p2',
    type: 'paragraph',
    content: 'Show the constraint or naive approach that breaks.',
    props: {},
  },
  { id: 'beat-h3', type: 'heading-2', content: '3. Walkthrough & Demo', props: {} },
  {
    id: 'beat-c1',
    type: 'check-list',
    content: 'Step through the key visual transition',
    props: { checked: false },
  },
  {
    id: 'beat-c2',
    type: 'check-list',
    content: 'Highlight the core invariant / aha moment',
    props: { checked: false },
  },
  { id: 'beat-h4', type: 'heading-2', content: '4. Takeaway & Close', props: {} },
  {
    id: 'beat-p4',
    type: 'paragraph',
    content: 'Summarize the mental model and next step.',
    props: {},
  },
]);

const TRANSCRIPT_NOTES_BLOCKS_JSON = JSON.stringify([
  { id: 'tr-h1', type: 'heading-2', content: 'Talking Points', props: {} },
  { id: 'tr-b1', type: 'bullet-list', content: 'Opening hook line', props: {} },
  { id: 'tr-b2', type: 'bullet-list', content: 'Key transition cue', props: {} },
  { id: 'tr-h2', type: 'heading-2', content: 'Timestamps & Cues', props: {} },
  { id: 'tr-b3', type: 'bullet-list', content: '00:00 — Intro & context', props: {} },
  { id: 'tr-b4', type: 'bullet-list', content: '01:30 — Live walkthrough', props: {} },
]);

const PUBLISH_CHECKLIST_BLOCKS_JSON = JSON.stringify([
  { id: 'pub-h1', type: 'heading-2', content: 'Publish Checklist', props: {} },
  {
    id: 'pub-c1',
    type: 'check-list',
    content: 'Final title & thumbnail variants',
    props: { checked: false },
  },
  {
    id: 'pub-c2',
    type: 'check-list',
    content: 'Description hook, links & resources',
    props: { checked: false },
  },
  {
    id: 'pub-c3',
    type: 'check-list',
    content: 'Chapter timestamps (00:00 start)',
    props: { checked: false },
  },
  {
    id: 'pub-c4',
    type: 'check-list',
    content: 'Captions reviewed & end screen set',
    props: { checked: false },
  },
]);

export const IDEA_CATALOG: readonly IdeaCatalogItem[] = [
  note(
    'video-idea',
    'Video idea',
    'video',
    LightbulbIcon,
    'Shape the audience, promise, angle and hook.',
    ['concept', 'audience', 'hook', 'idea'],
    { kind: 'idea', title: 'Video idea', color: 'sun', meta: { creativeStage: 'idea' } },
  ),
  note(
    'video-outline',
    'Beat sheet',
    'video',
    FileTextIcon,
    'Arrange the opening, key beats and closing call to action.',
    ['outline', 'beats', 'structure', 'story'],
    {
      kind: 'doc',
      title: 'Beat sheet',
      color: 'amber',
      blocksJson: BEAT_SHEET_BLOCKS_JSON,
      width: 370,
      height: 300,
      meta: { creativeStage: 'outline' },
    },
  ),
  note(
    'video-visual',
    'Visual reference',
    'video',
    ImageIcon,
    'Collect a shot, screenshot, frame or thumbnail reference.',
    ['shot', 'frame', 'thumbnail', 'image'],
    { kind: 'image', title: 'Visual reference', meta: { creativeStage: 'visual' } },
  ),
  note(
    'video-transcript',
    'Transcript notes',
    'video',
    FileTextIcon,
    'Review spoken lines, captions and recording notes.',
    ['transcript', 'captions', 'retakes', 'notes'],
    {
      kind: 'doc',
      title: 'Transcript notes',
      color: 'sky',
      blocksJson: TRANSCRIPT_NOTES_BLOCKS_JSON,
      width: 370,
      height: 300,
      meta: { creativeStage: 'transcript' },
    },
  ),
  note(
    'video-publish',
    'Publish checklist',
    'video',
    ListTodoIcon,
    'Plan title, description, chapters and final export.',
    ['publish', 'metadata', 'chapters', 'export'],
    {
      kind: 'doc',
      title: 'Publish checklist',
      color: 'mint',
      blocksJson: PUBLISH_CHECKLIST_BLOCKS_JSON,
      width: 370,
      height: 300,
      meta: { creativeStage: 'publish' },
    },
  ),
  {
    id: 'video-section',
    label: 'Production section',
    description: 'Group the cards for one production phase.',
    icon: LayoutGridIcon,
    category: 'video',
    keywords: ['group', 'phase', 'section'],
    action: { type: 'section' },
  },
  // Basics
  note(
    'idea',
    'Idea',
    'basics',
    NotebookPenIcon,
    'A lined notepad note for a thought, list or observation.',
    [
      'note',
      'notepad',
      'sticky',
      'post-it',
      'postit',
      'memo',
      'thought',
      'brainstorm',
      'card',
      'text',
    ],
    { kind: 'idea', title: 'Idea', color: 'sun' },
  ),
  note(
    'doc',
    'Document',
    'basics',
    FileTextIcon,
    'A page with headings, lists, checklists and code.',
    ['page', 'doc', 'document', 'write', 'notion', 'block', 'notes'],
    { kind: 'doc', title: 'Untitled page', width: 360, height: 320 },
  ),
  note(
    'code',
    'Code',
    'basics',
    Code2Icon,
    'A shared code editor card with run and complexity tools.',
    ['editor', 'solution', 'snippet', 'program', 'typescript', 'python'],
    {
      kind: 'code',
      title: 'Solution.java',
      color: 'mint',
      language: 'java',
      body: 'public class Solution {\n    public static void main(String[] args) {\n        // Implementation\n    }\n}\n',
    },
  ),
  note(
    'sketch',
    'Sketch',
    'basics',
    PenToolIcon,
    'A freehand drawing card for diagrams and walkthroughs.',
    ['whiteboard', 'draw', 'diagram', 'pen', 'doodle'],
    { kind: 'whiteboard', title: 'Sketch', color: 'lavender' },
  ),
  note(
    'system-design',
    'System design',
    'basics',
    NetworkIcon,
    'Architecture diagram with 40 cloud primitives, 16 templates, linter and traffic sim.',
    [
      'system',
      'system design',
      'architecture',
      'diagram',
      'distributed',
      'microservices',
      'cloud',
      'aws',
      'whiteboard',
    ],
    { kind: 'whiteboard', title: 'System Design', color: 'lavender' },
  ),
  note(
    'image',
    'Image',
    'basics',
    ImageIcon,
    'A picture or screenshot reference.',
    ['picture', 'photo', 'screenshot', 'upload', 'media'],
    { kind: 'image', title: 'Image' },
  ),
  {
    id: 'section',
    label: 'Section',
    description: 'A frame that groups cards together.',
    icon: LayoutGridIcon,
    category: 'basics',
    keywords: ['frame', 'group', 'area', 'container', 'column', 'lane'],
    action: { type: 'section' },
  },

  // Learning
  {
    id: 'problem',
    label: 'Problem…',
    description: 'Pick a practice problem from the library.',
    icon: BookOpenTextIcon,
    category: 'learning',
    keywords: ['library', 'practice', 'interview', 'exercise', 'algorithm', 'coding'],
    action: { type: 'library', tab: 'problem' },
  },
  {
    id: 'room',
    label: 'Memory room…',
    description: 'Pick a memory room scene from the library.',
    icon: DoorOpenIcon,
    category: 'learning',
    keywords: ['library', 'scene', 'palace', 'recall', 'memorize', 'memory'],
    action: { type: 'library', tab: 'room' },
  },
  {
    id: 'simulator-stack',
    label: 'Simulator stack…',
    description: 'Browse and pick an interactive topic simulator from the stack.',
    icon: LayersIcon,
    category: 'learning',
    keywords: [
      'library',
      'simulator',
      'stack',
      'simulation',
      'interactive',
      'anomaly',
      'mahalanobis',
      'z-score',
      'isolation forest',
      'autoencoder',
    ],
    action: { type: 'library', tab: 'simulator' },
  },
  {
    id: 'from-app',
    label: 'From the app…',
    description: 'Search lessons, courses, scenes, skills, games and plans.',
    icon: AppWindowIcon,
    category: 'learning',
    keywords: [
      'app',
      'search',
      'lesson',
      'course',
      'scene',
      'skill',
      'game',
      'plan',
      'glossary',
      'link',
    ],
    action: { type: 'library', tab: 'app' },
  },
  note(
    'simulator',
    'Topic simulator',
    'learning',
    SlidersHorizontalIcon,
    'An interactive mathematical, spatial, neural, or algorithmic topic simulator unit.',
    [
      'simulator',
      'simulation',
      'interactive',
      'math',
      'anomaly',
      'mahalanobis',
      'z-score',
      'isolation forest',
      'autoencoder',
    ],
    { kind: 'simulator', title: 'Topic simulator', color: 'sky' },
  ),
  note(
    'scene-link',
    'Memory scene',
    'learning',
    BrainIcon,
    'A Scene Book spread with its art, your recall cue and a link to the scene.',
    ['memory', 'scene', 'scene book', 'mnemonic', 'recall', 'cue', 'anchor', 'link'],
    { kind: 'scene-link', title: 'Memory scene', color: 'lavender' },
  ),
  note(
    'dojo-mini',
    'Dojo drill',
    'learning',
    SwordsIcon,
    'Whiteboard micro-drills, blitz questions, and invariant checks.',
    ['dojo', 'drill', 'quiz', 'blitz', 'challenge', 'invariant', 'streak'],
    { kind: 'dojo-mini', title: 'Dojo drill', color: 'amber' },
  ),

  // Algorithms
  note(
    'ds-visualizer',
    'Data structure',
    'algorithms',
    BoxesIcon,
    'A binary search tree, a two-pointer array and a graph to walk through.',
    ['bst', 'tree', 'binary search tree', 'pointers', 'array', 'graph', 'adjacency', 'ds'],
    { kind: 'ds-visualizer', title: 'Data structure', color: 'sky' },
  ),
  note(
    'trace-table',
    'Trace table',
    'algorithms',
    TableIcon,
    'Step-by-step iteration variable tracker and state inspector.',
    ['trace', 'table', 'steps', 'variables', 'iteration', 'state', 'inspector', 'execution'],
    { kind: 'trace-table', title: 'Trace table', color: 'sky' },
  ),
  note(
    'complexity-calc',
    'Big-O analyzer',
    'algorithms',
    ChartLineIcon,
    'Asymptotic complexity comparator and constraint N advisor.',
    ['big o', 'complexity', 'time', 'space', 'asymptotic', 'n', 'constraints'],
    { kind: 'complexity-calc', title: 'Big-O analyzer', color: 'amber' },
  ),
  note(
    'recursion-tree',
    'Recursion tree',
    'algorithms',
    NetworkIcon,
    'Visual call tree with memoized DP overlapping subproblem pruning.',
    ['recursion', 'tree', 'memoization', 'dp', 'call stack', 'subproblems', 'fibonacci'],
    { kind: 'recursion-tree', title: 'Recursion tree', color: 'lavender' },
  ),
  note(
    'pattern-archetype',
    'Pattern',
    'algorithms',
    TargetIcon,
    'Algorithmic pattern reference, invariant blueprints and code templates.',
    ['pattern', 'archetype', 'sliding window', 'two pointers', 'monotonic stack', 'dsu'],
    { kind: 'pattern-archetype', title: 'Pattern', color: 'mint' },
  ),
  note(
    'test-matrix',
    'Test matrix',
    'algorithms',
    ShieldCheckIcon,
    'Edge-case test matrix generator and coverage checklist.',
    ['tests', 'edge cases', 'matrix', 'assertions', 'null', 'empty', 'duplicates'],
    { kind: 'test-matrix', title: 'Test matrix', color: 'rose' },
  ),

  // Measure
  note(
    'metric-input',
    'Input metric',
    'measure',
    SlidersHorizontalIcon,
    'A lever the team can move directly; its value feeds a KPI.',
    ['metric', 'input', 'driver', 'lever', 'number', 'value'],
    { kind: 'metric', title: 'Input metric', color: 'sky', meta: { tier: 'input', agg: 'manual' } },
  ),
  note(
    'metric-kpi',
    'KPI',
    'measure',
    GaugeIcon,
    'A key result fed by input metrics; rolls up as an average.',
    ['metric', 'kpi', 'key result', 'okr', 'average', 'avg'],
    { kind: 'metric', title: 'KPI', color: 'mint', meta: { tier: 'kpi', agg: 'avg' } },
  ),
  note(
    'metric-north-star',
    'North star',
    'measure',
    CompassIcon,
    'The one number everything else ladders up to.',
    ['metric', 'north star', 'goal', 'objective', 'target'],
    {
      kind: 'metric',
      title: 'North star',
      color: 'sun',
      meta: { tier: 'north-star', agg: 'sum' },
    },
  ),
  note(
    'metric-criterion',
    'Scorecard criterion',
    'measure',
    ClipboardCheckIcon,
    'One scored criterion of a rubric or scorecard.',
    ['metric', 'rubric', 'score', 'criterion', 'criteria', 'grade', 'rating'],
    {
      kind: 'metric',
      title: 'Criterion',
      color: 'lavender',
      meta: { tier: 'criterion', agg: 'score' },
    },
  ),

  // Decide (Action item joins from the interview block below)
  note(
    'question',
    'Question',
    'decide',
    HelpCircleIcon,
    'Something to answer or look into.',
    ['ask', 'open', 'unknown', 'clarify'],
    { kind: 'question', title: 'Question', color: 'sky' },
  ),
  note(
    'decision',
    'Decision',
    'decide',
    ScaleIcon,
    'A choice the group made, with its reason.',
    ['choice', 'agreed', 'resolve', 'outcome'],
    { kind: 'decision', title: 'Decision', color: 'mint' },
  ),

  // Shapes
  note(
    'shape-terminal',
    'Start / end',
    'shapes',
    PillIcon,
    'A pill-shaped flowchart terminal.',
    ['flowchart', 'shape', 'terminal', 'pill', 'begin', 'finish'],
    { kind: 'idea', title: 'Start', color: 'mint', shape: 'pill' },
  ),
  note(
    'shape-branch',
    'Branch',
    'shapes',
    DiamondIcon,
    'A diamond-shaped flowchart decision.',
    ['flowchart', 'shape', 'diamond', 'if', 'condition', 'decision'],
    { kind: 'decision', title: 'Condition?', color: 'amber', shape: 'diamond' },
  ),
  note(
    'shape-data',
    'Data store',
    'shapes',
    DatabaseIcon,
    'A cylinder for a database, cache or queue.',
    ['flowchart', 'shape', 'cylinder', 'database', 'storage', 'cache', 'queue'],
    { kind: 'idea', title: 'Data store', color: 'lavender', shape: 'cylinder' },
  ),
  note(
    'shape-io',
    'Input / output',
    'shapes',
    FileInputIcon,
    'A parallelogram for input or output.',
    ['flowchart', 'shape', 'parallelogram', 'io', 'input', 'output'],
    { kind: 'idea', title: 'Input', color: 'sky', shape: 'parallelogram' },
  ),

  // Interview
  note(
    'interview-question',
    'Interview question',
    'interview',
    MessageCircleQuestionIcon,
    'A question to ask the candidate.',
    ['interview', 'ask', 'prompt', 'candidate', 'question'],
    { kind: 'question', title: 'Interview question', color: 'sky', tags: ['interview'] },
  ),
  note(
    'interview-follow-up',
    'Follow-up',
    'interview',
    CornerDownRightIcon,
    'A probe that digs deeper into an answer.',
    ['interview', 'probe', 'drill down', 'dig', 'question'],
    { kind: 'question', title: 'Follow-up', color: 'lavender', tags: ['interview', 'follow-up'] },
  ),
  note(
    'interview-red-flag',
    'Red flag',
    'interview',
    FlagIcon,
    'A concern worth raising in the debrief.',
    ['interview', 'concern', 'risk', 'warning', 'negative'],
    { kind: 'idea', title: 'Red flag', color: 'rose', tags: ['interview', 'red-flag'] },
  ),
  note(
    'interview-strength',
    'Strength',
    'interview',
    ThumbsUpIcon,
    'Evidence of a strong signal.',
    ['interview', 'positive', 'signal', 'good', 'praise'],
    { kind: 'idea', title: 'Strength', color: 'mint', tags: ['interview', 'strength'] },
  ),
  note(
    'interview-action',
    'Action item',
    'decide',
    ListTodoIcon,
    'A next step with an owner.',
    ['todo', 'task', 'next step', 'follow up', 'owner'],
    { kind: 'decision', title: 'Action item', color: 'amber', tags: ['action-item'] },
  ),
  // Interviewer tools: picking one opens its panel in the mode dock (no card is added).
  ...INTERVIEW_PANELS.map((panel) =>
    note(
      `interview-tool-${panel.id}`,
      panel.label,
      'interview',
      panel.icon,
      panel.description,
      ['interview', 'tool', ...panel.keywords],
      {
        kind: 'interview',
        title: panel.label,
        color: panel.color,
        meta: { panel: panel.id },
        width: panel.size.width,
        height: panel.size.height,
      },
    ),
  ),
  // Session Toolkit tools pin to the rail on the board's right edge (synced in a live session).
  ...TOOLKIT_CATALOG.map((tool): IdeaCatalogItem => ({
    id: `session-tool-${tool.id}`,
    label: tool.title,
    description: tool.description,
    icon: tool.icon,
    category: 'tools',
    keywords: ['tool', 'session', 'live', 'pin', 'rail', ...tool.keywords],
    action: { type: 'tool', tool: tool.id },
  })),
];

const ITEMS_BY_ID = new Map(IDEA_CATALOG.map((item) => [item.id, item]));
const CATEGORY_BY_ID = new Map(IDEA_CATALOG_CATEGORIES.map((category) => [category.id, category]));

export function catalogItem(id: string): IdeaCatalogItem | undefined {
  return ITEMS_BY_ID.get(id);
}

function catalogCategory(id: IdeaCatalogCategoryId): IdeaCatalogCategory {
  return CATEGORY_BY_ID.get(id) ?? IDEA_CATALOG_CATEGORIES[0]!;
}

/** The item adds an interviewer tool card (host-only). */
export function addsInterviewTool(item: IdeaCatalogItem): boolean {
  return (
    item.action.type === 'tool' ||
    (item.action.type === 'note' && item.action.preset.kind === 'interview')
  );
}

/**
 * Session tools (the right-edge tool rail) and interviewer panels (the mode
 * dock) already have a home of their own: search finds them, but the add
 * panels and the radial menu leave them out instead of listing them twice.
 */
export function opensOwnSurface(item: IdeaCatalogItem): boolean {
  return addsInterviewTool(item);
}

export function catalogFamily(item: IdeaCatalogItem): IdeaCatalogFamily {
  return catalogCategory(item.category).family;
}

/** Cards a new link can point at — sections and library pickers cannot. */
export function isConnectableCatalogItem(item: IdeaCatalogItem): boolean {
  return item.action.type === 'note';
}

function normalize(text: string): string {
  return text.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[…]/g, '').trim();
}

function wordStarts(text: string, token: string): boolean {
  return text.startsWith(token) || text.split(/[\s/-]+/).some((word) => word.startsWith(token));
}

function tokenScore(item: IdeaCatalogItem, token: string): number {
  const label = normalize(item.label);
  if (label === token) return 10;
  if (label.startsWith(token)) return 8;
  if (wordStarts(label, token)) return 6;
  if (label.includes(token)) return 4;
  const keywords = item.keywords.map(normalize);
  if (keywords.some((keyword) => keyword === token)) return 4;
  if (keywords.some((keyword) => wordStarts(keyword, token))) return 3;
  if (normalize(catalogCategory(item.category).label).startsWith(token)) return 2;
  if (keywords.some((keyword) => keyword.includes(token))) return 1.5;
  if (normalize(item.description).includes(token)) return 1;
  return 0;
}

/**
 * Items matching every word of `query`, best first (label beats keyword beats
 * description); ties keep catalog order. An empty query returns everything.
 */
export function searchCatalog(
  query: string,
  items: readonly IdeaCatalogItem[] = IDEA_CATALOG,
): IdeaCatalogItem[] {
  const tokens = normalize(query).split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [...items];
  const scored: { item: IdeaCatalogItem; score: number; order: number }[] = [];
  items.forEach((item, order) => {
    let score = 0;
    for (const token of tokens) {
      const s = tokenScore(item, token);
      if (s === 0) return;
      score += s;
    }
    scored.push({ item, score, order });
  });
  return scored.sort((a, b) => b.score - a.score || a.order - b.order).map(({ item }) => item);
}

/** `items` grouped in category order; empty categories are left out. */
export function catalogByCategory(
  items: readonly IdeaCatalogItem[] = IDEA_CATALOG,
): { category: IdeaCatalogCategory; items: IdeaCatalogItem[] }[] {
  return IDEA_CATALOG_CATEGORIES.map((category) => ({
    category,
    items: items.filter((item) => item.category === category.id),
  })).filter((group) => group.items.length > 0);
}

/**
 * The `application/json` drag payload the board's stage drop accepts, or null
 * for items that need a picker first (library problems and rooms).
 */
export function catalogDragPayload(item: IdeaCatalogItem): Record<string, unknown> | null {
  const { action } = item;
  if (action.type === 'section') return { type: 'section', catalogId: item.id };
  if (action.type !== 'note') return null;
  const payload: Record<string, unknown> = { type: 'note', catalogId: item.id };
  for (const [key, value] of Object.entries(action.preset)) {
    if (value !== undefined) payload[key] = value;
  }
  payload.kind = action.preset.kind ?? 'idea';
  return payload;
}

// ---------------------------------------------------------------------------
// Personal shortcuts: favourites and recently used, kept per browser.

export const IDEA_PALETTE_FAVORITES_KEY = 'linear-pad:idea-palette-favorites';
export const IDEA_PALETTE_RECENT_KEY = 'linear-pad:idea-palette-recent';
const IDEA_PALETTE_RECENT_LIMIT = 6;
const PREFS_EVENT = 'linear-pad:idea-palette-prefs';
function readIds(key: string): string[] {
  try {
    const parsed: unknown = JSON.parse(safeLocal.getItem(key) ?? '[]');
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    return parsed.filter((id): id is string => {
      if (typeof id !== 'string' || !ITEMS_BY_ID.has(id) || seen.has(id)) return false;
      seen.add(id);
      return true;
    });
  } catch {
    return [];
  }
}

function writeIds(key: string, ids: string[]): void {
  safeLocal.setItem(key, JSON.stringify(ids));
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(PREFS_EVENT));
}

export function readCatalogFavorites(): string[] {
  return readIds(IDEA_PALETTE_FAVORITES_KEY);
}

export function toggleCatalogFavorite(id: string): string[] {
  const current = readCatalogFavorites();
  const next = current.includes(id)
    ? current.filter((entry) => entry !== id)
    : ITEMS_BY_ID.has(id)
      ? [...current, id]
      : current;
  writeIds(IDEA_PALETTE_FAVORITES_KEY, next);
  return next;
}

export function readRecentCatalogIds(): string[] {
  return readIds(IDEA_PALETTE_RECENT_KEY).slice(0, IDEA_PALETTE_RECENT_LIMIT);
}

/** Move `id` to the front of the recently-used list. */
export function recordCatalogUse(id: string): string[] {
  if (!ITEMS_BY_ID.has(id)) return readRecentCatalogIds();
  const next = [id, ...readRecentCatalogIds().filter((entry) => entry !== id)].slice(
    0,
    IDEA_PALETTE_RECENT_LIMIT,
  );
  writeIds(IDEA_PALETTE_RECENT_KEY, next);
  return next;
}

/** Re-read favourites/recents when this tab or another one changes them. */
export function subscribeCatalogPrefs(listener: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key === IDEA_PALETTE_FAVORITES_KEY || event.key === IDEA_PALETTE_RECENT_KEY)
      listener();
  };
  window.addEventListener(PREFS_EVENT, listener);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(PREFS_EVENT, listener);
    window.removeEventListener('storage', onStorage);
  };
}
