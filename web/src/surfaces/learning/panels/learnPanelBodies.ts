import { createElement, lazy, Suspense, type ComponentType } from 'react';
import { PANEL_EXTENSION_BODIES } from './extensions';

function lazyNamed(
  loader: () => Promise<Record<string, ComponentType>>,
  exportName: string,
): ComponentType {
  const Lazy = lazy(async () => {
    const mod = await loader();
    const component = mod[exportName];
    if (!component) throw new Error(`Missing panel export ${exportName}`);
    return { default: component };
  });
  const Wrapped: ComponentType = (props) =>
    createElement(Suspense, { fallback: null }, createElement(Lazy, props));
  return Wrapped;
}

const LazyProblemPanelBody = lazy(async () => {
  const { ProblemPanelBody } = await import('./problem/ProblemPanelBody');
  return { default: ProblemPanelBody };
});

const ProblemPanelBody: ComponentType = () => {
  return createElement(Suspense, { fallback: null }, createElement(LazyProblemPanelBody));
};

/**
 * Deferred Learn panel bodies — each kind is its own chunk so opening notes
 * does not evaluate whiteboard, viz, mermaid, or the editor.
 */
export const DEFERRED_LEARN_PANEL_BODIES: Record<string, ComponentType> = {
  problem: ProblemPanelBody,
  viz: lazyNamed(() => import('./visualize/VizPanelBody'), 'VizPanelBody'),
  jigsaw: lazyNamed(() => import('./problem/JigsawPanelBody'), 'JigsawPanelBody'),
  'design-mermaid': lazyNamed(
    () => import('./problem/MermaidDesignPanelBody'),
    'MermaidDesignPanelBody',
  ),
  'static-illustration': lazyNamed(
    () => import('./problem/ProblemIllustrationPanelBody'),
    'ProblemIllustrationPanelBody',
  ),
  bigo: lazyNamed(() => import('./visualize/BigOPanelBody'), 'BigOPanelBody'),
  reflect: lazyNamed(() => import('./practice/ReflectPanelBody'), 'ReflectPanelBody'),
  mastery: lazyNamed(() => import('./practice/MasteryPanelBody'), 'MasteryPanelBody'),
  mistakes: lazyNamed(() => import('./practice/MistakesPanelBody'), 'MistakesPanelBody'),
  bookmarks: lazyNamed(() => import('./workspace/BookmarksPanelBody'), 'BookmarksPanelBody'),
  editor: lazyNamed(() => import('./code/EditorPanelBody'), 'EditorPanelBody'),
  pattern: lazyNamed(() => import('./reference/PatternPanelBody'), 'PatternPanelBody'),
  'pattern-lesson': lazyNamed(
    () => import('./problem/PatternLessonPanelBody'),
    'PatternLessonPanelBody',
  ),
  glossary: lazyNamed(() => import('./reference/GlossaryPanelBody'), 'GlossaryPanelBody'),
  diff: lazyNamed(() => import('./reference/DiffPanelBody'), 'DiffPanelBody'),
  compare: lazyNamed(() => import('./visualize/ComparePanelBody'), 'ComparePanelBody'),
  'bruteforce-compare': lazyNamed(
    () => import('./visualize/BruteComparePanelBody'),
    'BruteComparePanelBody',
  ),
  path: lazyNamed(() => import('./reference/PathPanelBody'), 'PathPanelBody'),
  projects: lazyNamed(() => import('./workspace/ProjectsPanelBody'), 'ProjectsPanelBody'),
  notes: lazyNamed(() => import('./workspace/NotesPanelBody'), 'NotesPanelBody'),
  'block-sim': lazyNamed(
    () => import('@/surfaces/learning/learn/studio/components/typealong/EchoBlockSimPanelBody'),
    'EchoBlockSimPanelBody',
  ),
  whiteboard: lazyNamed(() => import('./visualize/WhiteboardPanelBody'), 'WhiteboardPanelBody'),
  complexity: lazyNamed(() => import('./practice/ComplexityPanelBody'), 'ComplexityPanelBody'),
  edgecases: lazyNamed(() => import('./practice/EdgeCasesPanelBody'), 'EdgeCasesPanelBody'),
  copy: lazyNamed(() => import('./code/CopyPanelBody'), 'CopyPanelBody'),
  ...PANEL_EXTENSION_BODIES,
};
