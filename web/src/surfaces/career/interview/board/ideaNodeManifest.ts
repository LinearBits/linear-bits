/**
 * What the board knows about each code-split card kind before its module has
 * loaded: name, icon, sizes, edit mode, reader and paper. Layout, labels,
 * menus and the palette read these; the body, badge, settings, actions, link
 * and summary come from the kind's own module once `ideaNodeLoader` has it.
 * The values mirror each module's `*_NODE`; `ideaNodeManifest.test.ts` keeps
 * them equal.
 */
import {
  AppWindow,
  BookOpenText,
  Boxes,
  Brain,
  ChartLine,
  Code2,
  DoorOpen,
  FileText,
  Film,
  Gauge,
  GitFork,
  Image as ImageIcon,
  MessagesSquare,
  Network,
  PencilLine,
  PenTool,
  Radio,
  Shapes,
  ShieldCheck,
  SlidersHorizontal,
  Swords,
  Table,
  Target,
} from 'lucide-react';
import type { IdeaKind } from './ideaBoardDocument';
import type { IdeaNodeKindModule } from './ideaNodeTypes';

/** Text kinds stay in the board chunk: they are most cards, and the fallback kind. */
type EagerIdeaKind = 'idea' | 'question' | 'decision';
export type LazyIdeaKind = Exclude<IdeaKind, EagerIdeaKind>;

export type IdeaNodeManifest = Pick<
  IdeaNodeKindModule,
  'kind' | 'label' | 'icon' | 'size' | 'minSize' | 'edit' | 'reader' | 'skin'
>;

const notebook = () => 'notebook' as const;
const typealong = () => 'typealong' as const;

export const IDEA_NODE_MANIFEST: { readonly [K in LazyIdeaKind]: IdeaNodeManifest & { kind: K } } =
  {
    code: {
      kind: 'code',
      label: 'Code',
      icon: Code2,
      size: { width: 380, height: 240 },
      minSize: { width: 220, height: 120 },
      edit: 'inline',
      skin: typealong,
    },
    whiteboard: {
      kind: 'whiteboard',
      label: 'Sketch',
      icon: PenTool,
      size: { width: 720, height: 520 },
      minSize: { width: 440, height: 320 },
      edit: 'inline',
    },
    image: {
      kind: 'image',
      label: 'Image',
      icon: ImageIcon,
      size: { width: 300, height: 220 },
      minSize: { width: 160, height: 120 },
      edit: 'inline',
    },
    problem: {
      kind: 'problem',
      label: 'Problem',
      icon: BookOpenText,
      size: { width: 360, height: 300 },
      minSize: { width: 240, height: 150 },
      edit: 'inline',
      skin: notebook,
    },
    room: {
      kind: 'room',
      label: 'Memory room',
      icon: DoorOpen,
      size: { width: 320, height: 272 },
      minSize: { width: 220, height: 160 },
      edit: 'inline',
      skin: notebook,
    },
    metric: {
      kind: 'metric',
      label: 'Metric',
      icon: Gauge,
      size: { width: 288, height: 204 },
      minSize: { width: 200, height: 120 },
      edit: 'inline',
    },
    interview: {
      kind: 'interview',
      label: 'Interview',
      icon: MessagesSquare,
      size: { width: 420, height: 500 },
      minSize: { width: 300, height: 220 },
      edit: 'none',
    },
    tool: {
      kind: 'tool',
      label: 'Session tool',
      icon: Radio,
      size: { width: 480, height: 540 },
      minSize: { width: 320, height: 260 },
      edit: 'none',
    },
    app: {
      kind: 'app',
      label: 'From the app',
      icon: AppWindow,
      size: { width: 300, height: 168 },
      minSize: { width: 210, height: 110 },
      edit: 'inline',
      skin: (note) => (note.meta.entity === 'dojo' ? 'notebook' : undefined),
    },
    doc: {
      kind: 'doc',
      label: 'Document',
      icon: FileText,
      size: { width: 310, height: 230 },
      minSize: { width: 220, height: 140 },
      edit: 'inline',
      reader: true,
    },
    animation: {
      kind: 'animation',
      label: 'Animation',
      icon: Film,
      size: { width: 520, height: 560 },
      minSize: { width: 440, height: 480 },
      edit: 'none',
      skin: notebook,
    },
    'ds-visualizer': {
      kind: 'ds-visualizer',
      label: 'Data structure',
      icon: Boxes,
      size: { width: 340, height: 270 },
      minSize: { width: 260, height: 200 },
      edit: 'none',
    },
    'trace-table': {
      kind: 'trace-table',
      label: 'Trace table',
      icon: Table,
      size: { width: 460, height: 280 },
      minSize: { width: 340, height: 200 },
      edit: 'inline',
    },
    'complexity-calc': {
      kind: 'complexity-calc',
      label: 'Big-O analyzer',
      icon: ChartLine,
      size: { width: 380, height: 290 },
      minSize: { width: 320, height: 240 },
      edit: 'none',
    },
    'recursion-tree': {
      kind: 'recursion-tree',
      label: 'Recursion tree',
      icon: Network,
      size: { width: 440, height: 350 },
      minSize: { width: 340, height: 260 },
      edit: 'none',
    },
    'pattern-archetype': {
      kind: 'pattern-archetype',
      label: 'Pattern',
      icon: Target,
      size: { width: 440, height: 360 },
      minSize: { width: 340, height: 260 },
      edit: 'none',
    },
    'test-matrix': {
      kind: 'test-matrix',
      label: 'Test matrix',
      icon: ShieldCheck,
      size: { width: 440, height: 350 },
      minSize: { width: 340, height: 260 },
      edit: 'inline',
    },
    'scene-link': {
      kind: 'scene-link',
      label: 'Memory scene',
      icon: Brain,
      size: { width: 400, height: 300 },
      minSize: { width: 300, height: 220 },
      edit: 'none',
      skin: notebook,
    },
    'dojo-mini': {
      kind: 'dojo-mini',
      label: 'Dojo drill',
      icon: Swords,
      size: { width: 440, height: 360 },
      minSize: { width: 340, height: 280 },
      edit: 'none',
    },
    'anim-code': {
      kind: 'anim-code',
      label: 'Animation code',
      icon: Code2,
      size: { width: 460, height: 380 },
      minSize: { width: 280, height: 200 },
      edit: 'none',
      skin: typealong,
    },
    similar: {
      kind: 'similar',
      label: 'Similar problems',
      icon: Shapes,
      size: { width: 360, height: 220 },
      minSize: { width: 240, height: 120 },
      edit: 'none',
      skin: notebook,
    },
    doodle: {
      kind: 'doodle',
      label: 'Doodles',
      icon: PencilLine,
      size: { width: 440, height: 440 },
      minSize: { width: 300, height: 260 },
      edit: 'none',
      skin: notebook,
    },
    simulator: {
      kind: 'simulator',
      label: 'Topic simulator',
      icon: SlidersHorizontal,
      size: { width: 520, height: 460 },
      minSize: { width: 360, height: 320 },
      edit: 'none',
    },
    'problem-tree': {
      kind: 'problem-tree',
      label: 'Similarity node',
      icon: GitFork,
      size: { width: 620, height: 560 },
      minSize: { width: 360, height: 140 },
      edit: 'inline',
      skin: notebook,
    },
  };
