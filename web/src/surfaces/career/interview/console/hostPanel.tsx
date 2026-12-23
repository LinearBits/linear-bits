/**
 * Shared host-tool chrome for the interviewer tools (board tool cards). Replaces the 7 near-identical
 * HostToolGate wrappers and the 3 duplicated live-host predicates that used to live
 * inline in interviewWidgets.tsx.
 */
import { useRef, type ComponentType, type ReactNode } from 'react';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { useCanvasCollab } from '@/surfaces/collaboration/collab/CanvasCollabProvider';
import { Notice } from '@linearbits/design/components';
import { useStudioField } from './studioStore';
import { useStudioSessionActions, useStudioSessionMeta } from './StudioSessionProvider';
import { useScrollCue } from './useScrollCue';

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

/** Tiny autosave state line: silent when idle/saved, explicit when in flight or failed. */
export function SaveStatusChip({ status }: { status: SaveStatus }) {
  const { loadError, hydrated } = useStudioSessionMeta();
  if (status === 'idle') return null;
  // A failed *read* also lands here as 'error'. "Retries on your next edit" is
  // the wrong promise then — nothing is queued and nothing will retry — so the
  // load banner below owns that case and this line stays out of the way.
  // Only while we are still unhydrated: once a read has succeeded, writes work
  // again and a later `loadError` (a failed manual Refresh) must not go on
  // swallowing real save failures.
  if (status === 'error' && loadError && !hydrated) return null;
  return (
    <span
      role="status"
      className={cn(
        'interview-save-status block',
        chromeText.xs,
        status === 'error' ? 'text-bad' : 'text-muted-foreground',
      )}
    >
      {status === 'saving'
        ? 'Saving…'
        : status === 'saved'
          ? 'Saved'
          : 'Couldn’t save — retries on your next edit'}
    </span>
  );
}

/**
 * Non-blocking banner for a failed session read. Deliberately not a gate: the
 * host still needs the panel's controls (not least "End interview"), they just
 * must not mistake an unloaded session for an empty one. Edits stay live
 * locally; StudioSessionProvider holds them back from the server until a read
 * succeeds, so Retry is the path that makes them durable.
 */
function SessionLoadBanner() {
  const { loadError, loading, hydrated, refresh } = useStudioSessionMeta();
  // Gated on `!hydrated`, not on `loadError` alone: a Refresh that fails after
  // the session already loaded does not strand the host's edits, so promising
  // that "changes stay on this device" would be a lie.
  if (!loadError || hydrated) return null;
  return (
    <div
      role="alert"
      className={cn(
        'interview-load-error flex items-center justify-between gap-2 rounded-theme bg-badbg px-2 py-1 text-bad',
        chromeText.xs,
      )}
    >
      <span className="min-w-0 flex-1">
        Couldn’t load this session — changes stay on this device until it loads.
      </span>
      <button
        tabIndex={loading ? -1 : 0}
        type="button"
        onClick={() => void refresh()}
        disabled={loading}
        className="shrink-0 font-semibold underline-offset-2 hover:underline disabled:opacity-60"
      >
        {loading ? 'Retrying…' : 'Retry'}
      </button>
    </div>
  );
}

function hostToolPlaceholderCopy(
  collab: ReturnType<typeof useCanvasCollab>,
  practiceMode: boolean,
): {
  badgeTone: 'default' | 'warning';
  description: string;
} {
  if (practiceMode && !collab.isCollaborating) {
    return {
      badgeTone: 'default',
      description:
        'Practice run — host tools stay closed during a solo rehearsal. End & score to open the debrief, or start a live room to use this tool.',
    };
  }
  if (!collab.isCollaborating) {
    return {
      badgeTone: 'default',
      description:
        'Not in a live interview yet. Start or join a hosted interview session — this tool unlocks for the host once the room is connected.',
    };
  }
  if (!collab.isHost) {
    return {
      badgeTone: 'warning',
      description:
        'You’re in the room as a guest. Host-only tools (scorecard, notes, recap) stay on the host’s console during the live session.',
    };
  }
  if (collab.session.kind !== 'interview') {
    return {
      badgeTone: 'warning',
      description:
        'This room isn’t an interview session. Open Interview and host a live call to use this tool.',
    };
  }
  return {
    badgeTone: 'default',
    description:
      'Waiting for the live interview connection. Once the session is active, this host tool will appear here.',
  };
}

/**
 * Gate a host tool behind a live hosted session, with a friendly placeholder
 * otherwise. Debrief is exempt: once the room closes, panels stay editable
 * against the saved session (StudioSessionProvider retains the session id
 * through debrief), or locally when there is none.
 */
function HostToolGate({ title, children }: { title: string; children: ReactNode }) {
  const collab = useCanvasCollab();
  const debriefMode = useStudioField('debriefMode');
  const practiceMode = useStudioField('practiceMode');
  const { sessionId } = useStudioSessionActions();
  const liveHost = collab.isCollaborating && collab.isHost && collab.session.kind === 'interview';
  const debriefWorkspace = debriefMode && !collab.isCollaborating && sessionId != null;
  // A practice debrief, or an interview whose session never saved, has no
  // durable id — the notes and scores live only in this tab, so the gate stays
  // open (local-only) for the host to finish them and download the recap.
  const localDebrief = debriefMode && !collab.isCollaborating && sessionId == null;
  if (liveHost || debriefWorkspace || localDebrief) return <>{children}</>;
  const copy = hostToolPlaceholderCopy(collab, practiceMode);
  return (
    <div className="interview-tool-empty flex h-full min-h-0 items-center justify-center overflow-hidden p-3">
      <Notice
        badge="Host"
        badgeTone={copy.badgeTone}
        title={title}
        description={copy.description}
        className="w-full max-w-xs"
      />
    </div>
  );
}

/** The scroll container every host panel body sits in, with its overflow cue. */
function HostPanelScroll({ children }: { children: ReactNode }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  useScrollCue(scrollRef);
  return (
    <div ref={scrollRef} className="flex h-full min-h-0 flex-col gap-1.5 overflow-auto">
      {children}
    </div>
  );
}

/** Wrap a body in the host gate + scroll container — collapses the duplicate panel shells. */
export function hostPanel(title: string, Body: ComponentType): ComponentType {
  const Wrapped: ComponentType = () => (
    <HostToolGate title={title}>
      <HostPanelScroll>
        <SessionLoadBanner />
        <Body />
      </HostPanelScroll>
    </HostToolGate>
  );
  Wrapped.displayName = `HostPanel(${title})`;
  return Wrapped;
}
