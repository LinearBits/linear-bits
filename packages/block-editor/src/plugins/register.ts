// @ts-nocheck
/**
 * Core block plugin registration.
 * Importing this module auto-registers all built-in block types.
 */

import React from 'react';
import {
  ListOrderedIcon,
  CodeIcon,
  ImageIcon as ImageIcon,
  InfoIcon,
  VideoIcon,
  ToggleLeftIcon,
  CalculatorIcon,
  GitBranchIcon,
  BookmarkIcon,
  ColumnsIcon,
  BarChart3Icon,
  MusicIcon,
  FileTextIcon,
  MousePointerIcon,
  SparklesIcon,
  TableIcon,
  ClockIcon,
  BoxIcon,
  Grid3X3Icon,
  PanelLeftIcon,
  ChevronDownIcon,
  ExternalLinkIcon,
  Share2Icon,
  TargetIcon,
  MessageSquareIcon,
  StarIcon,
  LayersIcon,
  HighlighterIcon,
  DatabaseIcon,
  UsersIcon,
  PaperclipIcon,
} from 'lucide-react';
import { BLOCK_TYPES } from '../constants';
import { blockRegistry } from '../blockRegistry';
import type { BlockPlugin } from '../blockRegistry';
import { lazyBlockRenderer } from '../lazyBlockRenderer';
import {
  ParagraphPlugin,
  Heading1Plugin,
  Heading2Plugin,
  Heading3Plugin,
  BulletListPlugin,
  NumberedListPlugin,
  CheckboxPlugin,
  QuotePlugin,
  DividerPlugin,
} from './core';

// Retries a failed chunk once, and again from the block's Reset (see lazyBlockRenderer).
function blockLazy(importer: () => Promise<{ default: React.ComponentType<any> }>) {
  return lazyBlockRenderer(importer);
}

// Lazy-load block components, matching Block.tsx group chunks
const ImageBlock = blockLazy(() =>
  import('./MediaBlocks').then((m) => ({ default: m.ImageBlock })),
);
const VideoBlock = blockLazy(() =>
  import('./MediaBlocks').then((m) => ({ default: m.VideoBlock })),
);
const AudioBlock = blockLazy(() =>
  import('./MediaBlocks').then((m) => ({ default: m.AudioBlock })),
);
const FileBlock = blockLazy(() => import('./MediaBlocks').then((m) => ({ default: m.FileBlock })));
const TableBlock = blockLazy(() => import('./DataBlocks').then((m) => ({ default: m.TableBlock })));
const ProgressBlock = blockLazy(() =>
  import('./DataBlocks').then((m) => ({ default: m.ProgressBlock })),
);
const MetricsBlock = blockLazy(() =>
  import('./DataBlocks').then((m) => ({ default: m.MetricsBlock })),
);
const CodeBlock = blockLazy(() => import('./TextBlocks').then((m) => ({ default: m.CodeBlock })));
const CalloutBlock = blockLazy(() =>
  import('./TextBlocks').then((m) => ({ default: m.CalloutBlock })),
);
const ToggleBlock = blockLazy(() =>
  import('./TextBlocks').then((m) => ({ default: m.ToggleBlock })),
);
const MathBlock = blockLazy(() => import('./TextBlocks').then((m) => ({ default: m.MathBlock })));
const ColumnsBlock = blockLazy(() =>
  import('./LayoutBlocks').then((m) => ({ default: m.ColumnsBlock })),
);
const TabsBlock = blockLazy(() => import('./LayoutBlocks').then((m) => ({ default: m.TabsBlock })));
const AccordionBlock = blockLazy(() =>
  import('./LayoutBlocks').then((m) => ({ default: m.AccordionBlock })),
);
const MermaidBlock = blockLazy(() =>
  import('./EmbedBlocks').then((m) => ({ default: m.MermaidBlock })),
);
const BookmarkBlock = blockLazy(() =>
  import('./EmbedBlocks').then((m) => ({ default: m.BookmarkBlock })),
);
const EmbedBlock = blockLazy(() =>
  import('./EmbedBlocks').then((m) => ({ default: m.EmbedBlock })),
);
const PDFBlock = blockLazy(() => import('./EmbedBlocks').then((m) => ({ default: m.PDFBlock })));
const SocialEmbedBlock = blockLazy(() =>
  import('./EmbedBlocks').then((m) => ({ default: m.SocialEmbedBlock })),
);
const MapBlock = blockLazy(() => import('./EmbedBlocks').then((m) => ({ default: m.MapBlock })));
const ButtonBlock = blockLazy(() =>
  import('./InteractiveBlocks').then((m) => ({ default: m.ButtonBlock })),
);
const RatingBlock = blockLazy(() =>
  import('./InteractiveBlocks').then((m) => ({ default: m.RatingBlock })),
);
const StepsBlock = blockLazy(() =>
  import('./InteractiveBlocks').then((m) => ({ default: m.StepsBlock })),
);
const TimelineBlock = blockLazy(() =>
  import('./InteractiveBlocks').then((m) => ({ default: m.TimelineBlock })),
);
const BannerBlock = blockLazy(() =>
  import('./ContentBlocks').then((m) => ({ default: m.BannerBlock })),
);
const CardBlock = blockLazy(() =>
  import('./ContentBlocks').then((m) => ({ default: m.CardBlock })),
);
const HighlightBlock = blockLazy(() =>
  import('./ContentBlocks').then((m) => ({ default: m.HighlightBlock })),
);
const TestimonialBlock = blockLazy(() =>
  import('./ContentBlocks').then((m) => ({ default: m.TestimonialBlock })),
);
const GalleryBlock = blockLazy(() =>
  import('./ContentBlocks').then((m) => ({ default: m.GalleryBlock })),
);
const ComparisonBlock = blockLazy(() =>
  import('./ContentBlocks').then((m) => ({ default: m.ComparisonBlock })),
);
const KanbanBlock = blockLazy(() =>
  import('./AdvancedBlocks').then((m) => ({ default: m.KanbanBlock })),
);
const DatabaseBlock = blockLazy(() =>
  import('./AdvancedBlocks').then((m) => ({ default: m.DatabaseBlock })),
);
const AvatarGroupBlock = blockLazy(() =>
  import('./AdvancedBlocks').then((m) => ({ default: m.AvatarGroupBlock })),
);

// All core built-in blocks
const coreBlocks: BlockPlugin[] = [
  // Basic — Renderers come from plugins/core/; markdownShortcut drives auto-conversion on Space
  { ...ParagraphPlugin, category: 'Basic' },
  { ...Heading1Plugin, category: 'Basic', markdownShortcut: '#' },
  { ...Heading2Plugin, category: 'Basic', markdownShortcut: '##' },
  { ...Heading3Plugin, category: 'Basic', markdownShortcut: '###' },

  // Lists
  { ...BulletListPlugin, category: 'Lists', markdownShortcut: ['-', '*'] },
  { ...NumberedListPlugin, category: 'Lists', markdownShortcut: '1.' },
  { ...CheckboxPlugin, category: 'Lists', markdownShortcut: '[]' },
  {
    type: BLOCK_TYPES.TOGGLE,
    label: 'Toggle List',
    desc: 'Toggles can hide and show content.',
    icon: ToggleLeftIcon,
    category: 'Lists',
    Renderer: ToggleBlock,
  },

  // Media — canTurnInto: false because these are non-text containers
  {
    type: BLOCK_TYPES.IMAGE,
    label: 'Image',
    desc: 'Upload or embed with a link.',
    icon: ImageIcon,
    category: 'Media',
    Renderer: ImageBlock,
    canTurnInto: false,
  },
  {
    type: BLOCK_TYPES.VIDEO,
    label: 'Video',
    desc: 'Embed from YouTube, Vimeo, Loom.',
    icon: VideoIcon,
    category: 'Media',
    Renderer: VideoBlock,
    canTurnInto: false,
  },
  {
    type: BLOCK_TYPES.AUDIO,
    label: 'Audio',
    desc: 'Upload audio files.',
    icon: MusicIcon,
    category: 'Media',
    Renderer: AudioBlock,
    canTurnInto: false,
  },
  {
    type: BLOCK_TYPES.FILE,
    label: 'File',
    desc: 'Upload any file attachment.',
    icon: PaperclipIcon,
    category: 'Media',
    Renderer: FileBlock,
    canTurnInto: false,
  },
  {
    type: BLOCK_TYPES.PDF,
    label: 'PDF',
    desc: 'Embed PDF documents.',
    icon: FileTextIcon,
    category: 'Media',
    Renderer: PDFBlock,
    canTurnInto: false,
  },

  // Formatting
  { ...QuotePlugin, category: 'Formatting', markdownShortcut: '>' },
  {
    type: BLOCK_TYPES.CALLOUT,
    label: 'Callout',
    desc: 'Make writing stand out.',
    icon: InfoIcon,
    category: 'Formatting',
    Renderer: CalloutBlock,
    props: { type: 'info' },
  },
  { ...DividerPlugin, category: 'Formatting', markdownShortcut: '---' },
  {
    type: BLOCK_TYPES.BANNER,
    label: 'Banner',
    desc: 'Full-width announcement banner.',
    icon: SparklesIcon,
    category: 'Formatting',
    Renderer: BannerBlock,
  },

  // Code & Technical
  {
    type: BLOCK_TYPES.CODE,
    label: 'Code',
    desc: 'Code block with a language label.',
    icon: CodeIcon,
    category: 'Code & Technical',
    Renderer: CodeBlock,
    // New blocks start in the product's default language; saved ones without
    // a language stay JavaScript, as every converter reads them.
    props: { language: 'java' },
    markdownShortcut: '```',
  },
  {
    type: BLOCK_TYPES.MATH,
    label: 'Math Equation',
    desc: 'Mathematical formulas.',
    icon: CalculatorIcon,
    category: 'Code & Technical',
    Renderer: MathBlock,
  },
  {
    type: BLOCK_TYPES.MERMAID,
    label: 'Diagram',
    desc: 'Flowcharts and diagrams.',
    icon: GitBranchIcon,
    category: 'Code & Technical',
    Renderer: MermaidBlock,
    // Shows its source only: nothing draws the diagram yet.
    offered: false,
  },

  // Data & Layout — canTurnInto: false (structural containers, not text conversions)
  {
    type: BLOCK_TYPES.TABLE,
    label: 'Table',
    desc: 'Add tabular data.',
    icon: TableIcon,
    category: 'Data & Layout',
    Renderer: TableBlock,
    canTurnInto: false,
  },
  {
    type: BLOCK_TYPES.COLUMNS,
    label: 'Columns',
    desc: 'Multi-column layout.',
    icon: ColumnsIcon,
    category: 'Data & Layout',
    Renderer: ColumnsBlock,
    canTurnInto: false,
  },
  {
    type: BLOCK_TYPES.CARD,
    label: 'Card',
    desc: 'Content card with header.',
    icon: BoxIcon,
    category: 'Data & Layout',
    Renderer: CardBlock,
    canTurnInto: false,
  },
  {
    type: BLOCK_TYPES.METRICS,
    label: 'Metrics',
    desc: 'Display key metrics.',
    icon: BarChart3Icon,
    category: 'Data & Layout',
    Renderer: MetricsBlock,
    canTurnInto: false,
  },
  {
    type: BLOCK_TYPES.PROGRESS,
    label: 'Progress',
    desc: 'Progress bar indicator.',
    icon: BarChart3Icon,
    category: 'Data & Layout',
    Renderer: ProgressBlock,
    canTurnInto: false,
  },
  {
    type: BLOCK_TYPES.DATABASE,
    label: 'Database',
    desc: 'Simple database table.',
    icon: DatabaseIcon,
    category: 'Data & Layout',
    Renderer: DatabaseBlock,
    canTurnInto: false,
  },
  {
    type: BLOCK_TYPES.KANBAN,
    label: 'Kanban',
    desc: 'Kanban board for tasks.',
    icon: LayersIcon,
    category: 'Data & Layout',
    Renderer: KanbanBlock,
    canTurnInto: false,
  },
  {
    type: BLOCK_TYPES.GALLERY,
    label: 'Gallery',
    desc: 'Image gallery grid.',
    icon: Grid3X3Icon,
    category: 'Data & Layout',
    Renderer: GalleryBlock,
    canTurnInto: false,
  },

  // Interactive — canTurnInto: false
  {
    type: BLOCK_TYPES.BUTTON,
    label: 'Button',
    desc: 'Button with a label and link.',
    icon: MousePointerIcon,
    category: 'Interactive',
    Renderer: ButtonBlock,
    props: { label: 'Button' },
    canTurnInto: false,
  },
  {
    type: BLOCK_TYPES.ACCORDION,
    label: 'Accordion',
    desc: 'Collapsible FAQ sections.',
    icon: ChevronDownIcon,
    category: 'Interactive',
    Renderer: AccordionBlock,
    canTurnInto: false,
  },
  {
    type: BLOCK_TYPES.TABS,
    label: 'Tabs',
    desc: 'Tabbed content sections.',
    icon: PanelLeftIcon,
    category: 'Interactive',
    Renderer: TabsBlock,
    canTurnInto: false,
  },
  {
    type: BLOCK_TYPES.STEPS,
    label: 'Steps',
    desc: 'Numbered step-by-step guide.',
    icon: ListOrderedIcon,
    category: 'Interactive',
    Renderer: StepsBlock,
    canTurnInto: false,
  },
  {
    type: BLOCK_TYPES.TIMELINE,
    label: 'Timeline',
    desc: 'Timeline of events.',
    icon: ClockIcon,
    category: 'Interactive',
    Renderer: TimelineBlock,
    canTurnInto: false,
  },

  // Embeds — canTurnInto: false
  {
    type: BLOCK_TYPES.BOOKMARK,
    label: 'Bookmark',
    desc: 'Rich link preview.',
    icon: BookmarkIcon,
    category: 'Embeds',
    Renderer: BookmarkBlock,
    canTurnInto: false,
  },
  {
    type: BLOCK_TYPES.EMBED,
    label: 'Embed',
    desc: 'Embed any website.',
    icon: ExternalLinkIcon,
    category: 'Embeds',
    Renderer: EmbedBlock,
    canTurnInto: false,
  },
  {
    type: BLOCK_TYPES.SOCIAL_EMBED,
    label: 'Social Post',
    desc: 'Twitter, LinkedIn embed.',
    icon: Share2Icon,
    category: 'Embeds',
    Renderer: SocialEmbedBlock,
    canTurnInto: false,
    // Shows a placeholder card: nothing fetches or embeds the post yet.
    offered: false,
  },
  {
    type: BLOCK_TYPES.MAP,
    label: 'Map',
    desc: 'Google Maps location.',
    icon: TargetIcon,
    category: 'Embeds',
    Renderer: MapBlock,
    canTurnInto: false,
  },

  // Social & Team — canTurnInto: false
  {
    type: BLOCK_TYPES.TESTIMONIAL,
    label: 'Testimonial',
    desc: 'Customer testimonial quote.',
    icon: MessageSquareIcon,
    category: 'Social & Team',
    Renderer: TestimonialBlock,
    canTurnInto: false,
  },
  {
    type: BLOCK_TYPES.RATING,
    label: 'Rating',
    desc: 'Star rating display.',
    icon: StarIcon,
    category: 'Social & Team',
    Renderer: RatingBlock,
    canTurnInto: false,
  },
  {
    type: BLOCK_TYPES.AVATAR_GROUP,
    label: 'Team',
    desc: 'Team member avatars.',
    icon: UsersIcon,
    category: 'Social & Team',
    Renderer: AvatarGroupBlock,
    canTurnInto: false,
  },
  {
    type: BLOCK_TYPES.COMPARISON,
    label: 'Comparison',
    desc: 'Side-by-side comparison.',
    icon: LayersIcon,
    category: 'Social & Team',
    Renderer: ComparisonBlock,
    canTurnInto: false,
  },
  {
    type: BLOCK_TYPES.HIGHLIGHT,
    label: 'Highlight',
    desc: 'Highlighted text box.',
    icon: HighlighterIcon,
    category: 'Social & Team',
    Renderer: HighlightBlock,
    canTurnInto: false,
  },
];

let _registered = false;

function registerCoreBlocks(): void {
  if (_registered) return;
  _registered = true;
  for (const block of coreBlocks) {
    blockRegistry.register(block);
  }
}

// Auto-register when this module is first imported:
registerCoreBlocks();
