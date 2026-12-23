// @ts-nocheck
/**
 * Block Editor Constants
 * Centralized configuration for block types, languages, and styling
 */

import {
  InfoIcon,
  AlertTriangleIcon,
  AlertCircleIcon,
  CheckCircleIcon,
  SparklesIcon,
  FileTextIcon,
} from 'lucide-react';

// Block type identifiers
export const BLOCK_TYPES = {
  // Basic text blocks
  PARAGRAPH: 'paragraph',
  HEADING_1: 'heading-1',
  HEADING_2: 'heading-2',
  HEADING_3: 'heading-3',

  // List blocks
  BULLET_LIST: 'bullet-list',
  NUMBERED_LIST: 'numbered-list',
  CHECK_LIST: 'check-list',
  TOGGLE: 'toggle',

  // Media blocks
  IMAGE: 'image',
  VIDEO: 'video',
  AUDIO: 'audio',
  FILE: 'file',

  // Formatting blocks
  QUOTE: 'quote',
  CODE: 'code',
  CALLOUT: 'callout',
  DIVIDER: 'divider',

  // Advanced blocks
  TABLE: 'table',
  MATH: 'math',
  MERMAID: 'mermaid',
  BOOKMARK: 'bookmark',
  COLUMNS: 'columns',

  // Data visualization blocks
  PROGRESS: 'progress',
  METRICS: 'metrics',
  STATS: 'stats',

  // Interactive blocks
  BUTTON: 'button',
  ACCORDION: 'accordion',
  TABS: 'tabs',
  STEPS: 'steps',
  SIMULATOR: 'article-simulator',

  // Embed blocks
  EMBED: 'embed',
  PDF: 'pdf',
  SOCIAL_EMBED: 'social-embed',
  MAP: 'map',

  // Layout blocks
  CARD: 'card',
  BANNER: 'banner',
  TIMELINE: 'timeline',
  GALLERY: 'gallery',

  // Advanced content blocks
  TESTIMONIAL: 'testimonial',
  RATING: 'rating',
  COMPARISON: 'comparison',
  KANBAN: 'kanban',
  DATABASE: 'database',
  HIGHLIGHT: 'highlight',
  AVATAR_GROUP: 'avatar-group',
};

/**
 * Blocks that render `content` as editable text, so Backspace can merge a
 * paragraph into them. Anything else (a divider, table, diagram, embed) either
 * never draws `content` or reads it as source.
 */
export const TEXT_BLOCK_TYPES: ReadonlySet<string> = new Set([
  BLOCK_TYPES.PARAGRAPH,
  BLOCK_TYPES.HEADING_1,
  BLOCK_TYPES.HEADING_2,
  BLOCK_TYPES.HEADING_3,
  BLOCK_TYPES.BULLET_LIST,
  BLOCK_TYPES.NUMBERED_LIST,
  BLOCK_TYPES.CHECK_LIST,
  BLOCK_TYPES.QUOTE,
  BLOCK_TYPES.CALLOUT,
  BLOCK_TYPES.TOGGLE,
]);

// Programming language options for code blocks
export const CODE_LANGUAGES = [
  { id: 'javascript', label: 'JavaScript', color: '#f7df1e' },
  { id: 'typescript', label: 'TypeScript', color: '#3178c6' },
  { id: 'python', label: 'Python', color: '#3776ab' },
  { id: 'java', label: 'Java', color: '#007396' },
  { id: 'csharp', label: 'C#', color: '#68217a' },
  { id: 'cpp', label: 'C++', color: '#00599c' },
  { id: 'go', label: 'Go', color: '#00add8' },
  { id: 'rust', label: 'Rust', color: '#dea584' },
  { id: 'ruby', label: 'Ruby', color: '#cc342d' },
  { id: 'php', label: 'PHP', color: '#777bb4' },
  { id: 'swift', label: 'Swift', color: '#fa7343' },
  { id: 'kotlin', label: 'Kotlin', color: '#7f52ff' },
  { id: 'sql', label: 'SQL', color: '#e38c00' },
  { id: 'html', label: 'HTML', color: '#e34f26' },
  { id: 'css', label: 'CSS', color: '#1572b6' },
  { id: 'bash', label: 'Bash', color: '#4eaa25' },
  { id: 'json', label: 'JSON', color: '#000000' },
  { id: 'yaml', label: 'YAML', color: '#cb171e' },
  { id: 'markdown', label: 'Markdown', color: '#000000' },
  { id: 'plain', label: 'Plain Text', color: '#666666' },
];

// Callout types with colors and icons
export const CALLOUT_TYPES = [
  {
    id: 'info',
    label: 'Info',
    icon: InfoIcon,
    bg: 'bg-blue-50 dark:bg-blue-900/20',
    border: 'border-blue-200 dark:border-blue-800',
    text: 'text-blue-900 dark:text-blue-100',
    iconColor: 'text-blue-500',
  },
  {
    id: 'warning',
    label: 'Warning',
    icon: AlertTriangleIcon,
    bg: 'bg-amber-50 dark:bg-amber-900/20',
    border: 'border-amber-200 dark:border-amber-800',
    text: 'text-amber-900 dark:text-amber-100',
    iconColor: 'text-amber-500',
  },
  {
    id: 'error',
    label: 'Error',
    icon: AlertCircleIcon,
    bg: 'bg-red-50 dark:bg-red-900/20',
    border: 'border-red-200 dark:border-red-800',
    text: 'text-red-900 dark:text-red-100',
    iconColor: 'text-red-500',
  },
  {
    id: 'success',
    label: 'Success',
    icon: CheckCircleIcon,
    bg: 'bg-emerald-50 dark:bg-emerald-900/20',
    border: 'border-emerald-200 dark:border-emerald-800',
    text: 'text-emerald-900 dark:text-emerald-100',
    iconColor: 'text-emerald-500',
  },
  {
    id: 'tip',
    label: 'Tip',
    icon: SparklesIcon,
    bg: 'bg-purple-50 dark:bg-purple-900/20',
    border: 'border-purple-200 dark:border-purple-800',
    text: 'text-purple-900 dark:text-purple-100',
    iconColor: 'text-purple-500',
  },
  {
    id: 'note',
    label: 'Note',
    icon: FileTextIcon,
    bg: 'bg-slate-50 dark:bg-slate-800/50',
    border: 'border-slate-200 dark:border-slate-700',
    text: 'text-slate-900 dark:text-slate-100',
    iconColor: 'text-slate-500',
  },
];
