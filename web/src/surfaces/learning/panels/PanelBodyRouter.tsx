import { lazy, Suspense, useMemo, type ComponentType } from 'react';
import { resolvePanelKind } from '@/core/panelAliases';
import { loadInterviewPanelBodies } from '@/core/panelNodeBodyTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useInterviewVisibility } from '@/surfaces/learning/learn/studio/visibility/useInterviewVisibility';
import { TabBody } from './shared/TabBody';
import { isInterviewPanelKind } from './interviewPanelKinds';
import { PANEL_EXTENSION_IDS } from './extensions';

/** Panels whose content is rendered elsewhere (e.g. Code Studio node) render nothing here.
 *  NullBody kinds with chrome metadata in core/panelNodeChrome.ts: workbench, code, scratch. */
const NullBody: ComponentType = () => null;

/**
 * Panels intentionally kept in the lean router chunk.
 * Interview and heavier learning surfaces load from dedicated chunks.
 */
export const LEARN_PANEL_BODIES: Record<string, ComponentType> = {
  workbench: NullBody,
  // overview / quiz / build are composite Learning Studio surfaces dispatched
  // directly by PanelNodeBody (they pull CodeStudio + stage bodies that import
  // PanelBody — routing them here would create an import cycle).
  // badges merged into the `mastery` (Progress) body (PANEL_ALIASES).
  // watch + replay merged into the `diff` (Inspector) body; hints + cheatsheet into
  // the `pattern` (Reference) body (PANEL_ALIASES).
  // collab-code loads with CollabCodeStudio on demand (see PanelBody).
  code: NullBody,
  scratch: NullBody,
};

/** Keys routed through the deferred learn chunk (for registry coverage tests). */
export const DEFERRED_LEARN_PANEL_KIND_KEYS = [
  'viz',
  'jigsaw',
  'design-mermaid',
  'static-illustration',
  'problem',
  'bigo',
  'reflect',
  'mastery',
  'mistakes',
  'bookmarks',
  'editor',
  'pattern',
  'pattern-lesson',
  'glossary',
  'diff',
  'compare',
  'bruteforce-compare',
  'path',
  'projects',
  'notes',
  'block-sim',
  'whiteboard',
  'complexity',
  'edgecases',
  'copy',
  ...PANEL_EXTENSION_IDS,
] as const;

const LazyDeferredLearnPanelBody = lazy(async () => {
  const { DEFERRED_LEARN_PANEL_BODIES } = await import('./learnPanelBodies');
  function DeferredLearnPanelBody({ kind }: { kind: string }) {
    const Body = DEFERRED_LEARN_PANEL_BODIES[kind];
    return Body ? <Body /> : <TabBody kind={kind} />;
  }
  return { default: DeferredLearnPanelBody };
});

const LazyCollabEditorPanelBody = lazy(() =>
  import('@/surfaces/learning/learn/studio/CollabCodeStudio').then((module) => ({
    default: module.CollabEditorPanelBody,
  })),
);

const deferredLearnKindSet = new Set<string>(DEFERRED_LEARN_PANEL_KIND_KEYS);

export function PanelBody({ kind }: { kind: string }) {
  const runtime = useAppRuntime();
  const LazyInterviewPanelBody = useMemo(
    () =>
      lazy(async () => {
        const bodies = await loadInterviewPanelBodies(runtime);
        function InterviewPanelBody({ kind: interviewKind }: { kind: string }) {
          const Body = bodies[interviewKind];
          return Body ? <Body /> : <TabBody kind={interviewKind} />;
        }
        return { default: InterviewPanelBody };
      }),
    [runtime],
  );
  const resolved = resolvePanelKind(kind) || kind;
  const visibility = useInterviewVisibility(resolved);
  if (visibility === 'hidden') return null;
  // Resolve merged/legacy kinds on a miss so removed panels route to their canonical body.
  const Body = LEARN_PANEL_BODIES[kind] ?? LEARN_PANEL_BODIES[resolved];
  if (Body) return <Body />;
  if (kind === 'collab-code' || resolved === 'collab-code') {
    return (
      <Suspense fallback={null}>
        <LazyCollabEditorPanelBody />
      </Suspense>
    );
  }
  const deferredKind = deferredLearnKindSet.has(kind)
    ? kind
    : deferredLearnKindSet.has(resolved)
      ? resolved
      : null;
  if (deferredKind) {
    return (
      <Suspense fallback={null}>
        <LazyDeferredLearnPanelBody kind={deferredKind} />
      </Suspense>
    );
  }
  if (isInterviewPanelKind(kind) || isInterviewPanelKind(resolved)) {
    const interviewKind = isInterviewPanelKind(kind) ? kind : resolved;
    return (
      <Suspense fallback={null}>
        <LazyInterviewPanelBody kind={interviewKind} />
      </Suspense>
    );
  }
  return <TabBody kind={resolved} />;
}
