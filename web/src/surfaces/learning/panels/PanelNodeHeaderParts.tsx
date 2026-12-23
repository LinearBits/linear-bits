import { lazy, memo, useCallback, useMemo, useRef, type ReactNode } from 'react';
import { FileQuestionIcon, FileTextIcon } from 'lucide-react';
import { nodeIconGlyph, type PanelHeaderActionVariant } from '@/components/shared/nodeui';
import { writeClipboardText } from '@/platform/clipboard';
import { panelKindIcon } from '@/components/shared/nodeui/panelIcons';
import { channelFor } from '@/lib/canvas/consoleChannels';
import { NodeHeaderAction } from './NodeHeader';

export const ProblemHeaderMeta = lazy(() =>
  import('./problem/ProblemHeaderChrome').then((module) => ({
    default: module.ProblemHeaderMeta,
  })),
);
export const ProblemHeaderActions = lazy(() =>
  import('./problem/ProblemHeaderChrome').then((module) => ({
    default: module.ProblemHeaderActions,
  })),
);
export const ProblemVerifiedBadge = lazy(() =>
  import('@/surfaces/learning/learn/problems/verified/ProblemVerifiedBadge').then((module) => ({
    default: module.ProblemVerifiedBadge,
  })),
);
export const BriefGuidedToggle = lazy(() =>
  import('./problem/BriefGuidedToggle').then((module) => ({
    default: module.BriefGuidedToggle,
  })),
);
export const BoardCoachStrip = lazy(() =>
  import('./visualize/BoardCoachStrip').then((module) => ({
    default: module.BoardCoachStrip,
  })),
);
export const HeaderPlay = lazy(() =>
  import('./PanelHeaderControls').then((module) => ({ default: module.HeaderPlay })),
);
export const HeaderInputSelect = lazy(() =>
  import('./PanelHeaderControls').then((module) => ({ default: module.HeaderInputSelect })),
);
export const HeaderStep = lazy(() =>
  import('./PanelHeaderControls').then((module) => ({ default: module.HeaderStep })),
);
export const PanelHeaderLayoutMenu = lazy(() =>
  import('@/surfaces/collaboration/canvas/ui/PanelHeaderLayoutMenu').then((module) => ({
    default: module.PanelHeaderLayoutMenu,
  })),
);
export const PanelNodePresence = lazy(async () => {
  const [{ NodePresenceAvatars }, { useCanvasCollabOptional, usePeerSelectionsOptional }] =
    await Promise.all([
      import('@/surfaces/collaboration/collab/NodePresenceAvatars'),
      import('@/surfaces/collaboration/collab/canvasCollabContext'),
    ]);
  type Peers = Parameters<typeof NodePresenceAvatars>[0]['peers'];
  // Peer selections change rarely (cursor and viewport flushes do not reach this
  // context), and then only the headers whose own avatars changed re-render.
  const Avatars = memo(
    function Avatars({ peers, nodeId }: { peers: Peers; nodeId: string; sig: string }) {
      return <NodePresenceAvatars peers={peers} nodeId={nodeId} className="ms-1" />;
    },
    (a, b) => a.sig === b.sig && a.nodeId === b.nodeId,
  );
  function Presence({ nodeId }: { nodeId: string }) {
    const collab = useCanvasCollabOptional();
    const peers = usePeerSelectionsOptional();
    if (!collab?.isCollaborating || !peers) return null;
    const here = peers.filter((p) => p.selection.includes(nodeId));
    const sig = here.map((p) => `${p.id}\u0001${p.name}\u0001${p.color}`).join('\u0002');
    return <Avatars peers={here} nodeId={nodeId} sig={sig} />;
  }
  return { default: Presence };
});
export const PanelTraceAction = lazy(async () => {
  const [{ useCanvasFrame }, { traceOutputForPanel }] = await Promise.all([
    import('@/lib/canvas/canvasContext'),
    import('@/lib/canvas'),
  ]);
  function TraceAction({ kind, onPreview }: { kind: string | undefined; onPreview: () => void }) {
    // The frame context moves on every playback tick, and every expanded
    // visualize header mounts this action: the frame is only needed on click,
    // so it is read through a ref and the button element stays the same one
    // (React skips it) instead of re-rendering N header buttons per frame.
    const { frames, player } = useCanvasFrame();
    const latest = useRef({ kind, frames, index: player.index, onPreview });
    latest.current = { kind, frames, index: player.index, onPreview };
    const onClick = useCallback(() => {
      const current = latest.current;
      const snippet = traceOutputForPanel(current.kind ?? '', current.frames, current.index);
      // Best-effort: the preview opens either way, but an unhandled
      // rejection here would surface as a page-level error.
      void writeClipboardText(snippet).catch(() => undefined);
      current.onPreview();
    }, []);
    return useMemo(
      () => (
        <NodeHeaderAction variant="toggle" title="Preview trace" onClick={onClick}>
          <FileTextIcon className={nodeIconGlyph} />
        </NodeHeaderAction>
      ),
      [onClick],
    );
  }
  return { default: TraceAction };
});

export function headerKindIcon(kind: string | undefined, interview: boolean): ReactNode {
  if (interview) {
    const ch = channelFor(kind);
    if (ch) {
      const Icon = ch.icon;
      return <Icon className={nodeIconGlyph} />;
    }
  }
  return panelKindIcon(kind ?? '') ?? <FileQuestionIcon className={nodeIconGlyph} />;
}

/** Console-mode sharing hint after the title (design: "· shared" / "· private"). */
export const CONSOLE_META: Record<string, string> = {
  whiteboard: 'shared',
  'collab-code': 'shared',
  notes: 'private',
  workbench: 'prompt',
  'interview-session': 'host ops',
  'interview-evaluation': 'private',
  'interview-room': 'host',
  'interview-timeline': 'session',
  'interview-scorecard': 'private',
  'interview-export': 'handoff',
  'interview-recap': 'private',
  'prep-brief': 'step 1',
  'prep-agenda': 'step 2',
};

export const CONSOLE_TITLE: Record<string, string> = {
  whiteboard: 'Board',
  'collab-code': 'Code',
  notes: 'Notes',
  workbench: 'Prompt',
  'interview-session': 'Session',
  'interview-evaluation': 'Review',
  'prep-brief': 'Interview Setup',
  'prep-loop': 'Interview Loop',
  'prep-agenda': 'Plan & Questions',
  'prep-questions': 'Question Bank',
  'prep-defaults': 'Room Access',
};

/** What a read-only seat keeps: actions that change only this viewer's view. */
export const VIEW_ONLY_ACTIONS = new Set(['focus', 'bigo', 'side']);

/**
 * A single header action. Every panel action is declared here and rendered as a
 * visible button in the header action bar — nothing is hidden behind an overflow
 * "three-dot" menu. `group` places the action in a segment; a divider is drawn
 * before the `danger` segment so destructive actions read apart from benign ones.
 */
export interface NodeAction {
  id: string;
  title: string;
  icon: ReactNode;
  onClick: () => void;
  active?: boolean;
  danger?: boolean;
  disabled?: boolean;
  variant?: PanelHeaderActionVariant;
  className?: string;
}

export function ActionBar({ actions }: { actions: NodeAction[] }) {
  return (
    <>
      {actions.map((a, i) => {
        const prevDanger = i > 0 && actions[i - 1]?.danger;
        const dividerBefore = a.danger && !prevDanger;
        return (
          <span key={a.id} className="contents">
            {dividerBefore && (
              <span
                aria-hidden
                className="panel-node-header__divider mx-0.5 h-3.5 w-px self-center bg-edge"
              />
            )}
            <NodeHeaderAction
              variant={a.variant ?? (a.danger ? 'danger' : 'toggle')}
              active={!!a.active}
              disabled={!!a.disabled}
              title={a.title}
              onClick={a.onClick}
              {...(a.className ? { className: a.className } : {})}
            >
              {a.icon}
            </NodeHeaderAction>
          </span>
        );
      })}
    </>
  );
}
