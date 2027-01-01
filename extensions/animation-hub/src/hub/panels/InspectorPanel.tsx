import { useEffect, useMemo, useRef, useState } from 'react';
import { CopyButton } from '@linearbits/sdk/ui';
import {
  BracesIcon,
  BugIcon,
  PanelsTopLeftIcon,
  RotateCcwIcon,
  TriangleAlertIcon,
  WrapTextIcon,
} from 'lucide-react';
import { usePreview } from '../preview/PreviewProvider';
import { useHubPref } from '../model/useHubPref';
import { formatCount } from '../model/format';
import {
  Button,
  EmptyState,
  FOCUS_RING,
  IconButton,
  PanelToolbar,
  Segmented,
  type SegmentedOption,
} from '../ui/primitives';
import { PanelBoundary } from '../ui/PanelBoundary';
import { focusLost } from '../ui/focus';
import { cn } from '../ui/cn';

const VIEWS = ['plugin', 'state'] as const;
type InspectorView = (typeof VIEWS)[number];

const VIEW_OPTIONS: SegmentedOption<InspectorView>[] = [
  {
    value: 'plugin',
    icon: PanelsTopLeftIcon,
    label: 'Inspector',
    title: "The animation's own inspector",
  },
  { value: 'state', icon: BracesIcon, label: 'State', title: 'Raw frame state as JSON' },
];

function stringifyFrame(frame: object, compact: boolean): string {
  const state = (frame as { state?: unknown }).state ?? frame;
  try {
    return JSON.stringify(state, null, compact ? 0 : 2) ?? String(state);
  } catch {
    return String(state);
  }
}

/** Reflects the currently-playing frame — the plugin's own inspector if it has
 *  one, otherwise (or on request) a readable JSON dump of the frame state. */
export function InspectorPanel() {
  const { id, previewNonce, plugin, frame, frames, player } = usePreview();
  const [view, setView] = useHubPref<InspectorView>('inspector.view', 'plugin', VIEWS);
  const [wrap, setWrap] = useHubPref('inspector.wrap', true);
  const [compact, setCompact] = useHubPref('inspector.compact', false);
  const [compare, setCompare] = useState(false);
  const Inspector = plugin?.Inspector;
  const showState = !Inspector || view === 'state';
  const stateRef = useRef<HTMLDivElement>(null);
  const landOnState = useRef(false);

  useEffect(() => {
    if (!showState || !landOnState.current) return;
    landOnState.current = false;
    if (focusLost()) stateRef.current?.focus({ preventScroll: true });
  }, [showState]);

  // Pretty-printing a large frame state is this panel's real cost, and it
  // re-renders on every dock resize frame; only a new frame needs it again.
  const previous = compare ? frames[player.index - 1] : undefined;
  const json = useMemo(
    () => (frame && showState ? stringifyFrame(frame, compact) : ''),
    [frame, showState, compact],
  );
  const previousJson = useMemo(
    () => (previous && showState ? stringifyFrame(previous, compact) : ''),
    [previous, showState, compact],
  );
  const stateClass = cn(
    'rounded-lg border border-edge bg-panel2 p-3 font-mono text-[12px] leading-relaxed text-ink2',
    wrap ? 'whitespace-pre-wrap break-words' : 'overflow-x-auto whitespace-pre',
  );

  if (!plugin || !frame) {
    return (
      <EmptyState
        icon={BugIcon}
        title="Inspector"
        hint="Play an animation to inspect its frame state."
      />
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <PanelToolbar
        label="Inspector controls"
        start={
          <span className="text-[12px] tabular-nums text-ink3">
            Frame {formatCount(player.index + 1)} of {formatCount(frames.length)}
          </span>
        }
        end={
          <>
            {Inspector && (
              <Segmented
                label="Inspector view"
                options={VIEW_OPTIONS}
                value={view}
                onChange={setView}
              />
            )}
            {showState && (
              <>
                <Button size="xs" aria-pressed={compare} onClick={() => setCompare(!compare)}>
                  Compare previous
                </Button>
                <Button size="xs" aria-pressed={compact} onClick={() => setCompact(!compact)}>
                  Compact JSON
                </Button>
                <CopyButton text={json} iconOnly copyLabel="Copy frame JSON" />
                <IconButton
                  icon={WrapTextIcon}
                  label="Wrap long lines"
                  size="xs"
                  active={wrap}
                  onClick={() => setWrap(!wrap)}
                />
              </>
            )}
          </>
        }
      />
      <div
        ref={stateRef}
        className={cn(
          'min-h-0 flex-1 overflow-auto p-(--hub-pad)',
          FOCUS_RING,
          'focus-visible:ring-inset',
        )}
        {...(showState ? { role: 'region', 'aria-label': 'Frame state', tabIndex: 0 } : {})}
      >
        {showState ? (
          <>
            {frame.move?.caption && (
              <p className="mb-2 text-[12px] text-ink2">{frame.move.caption}</p>
            )}
            {compare && (
              <div className="mb-3 grid gap-1">
                <span className="text-xs text-ink3">
                  {previous ? `Previous frame ${formatCount(player.index)}` : 'No previous frame'}
                </span>
                {previous && <pre className={stateClass}>{previousJson}</pre>}
                <span className="mt-2 text-xs text-ink3">Current frame</span>
              </div>
            )}
            <pre className={stateClass}>{json}</pre>
          </>
        ) : (
          Inspector && (
            <PanelBoundary
              what="the animation's inspector"
              resetKeys={[id, previewNonce]}
              fallback={(retry) => (
                <div role="alert">
                  <EmptyState
                    icon={TriangleAlertIcon}
                    title="Could not show the animation's inspector."
                    hint="Its raw frame state is still available."
                  >
                    <div className="flex flex-wrap justify-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        icon={BracesIcon}
                        onClick={() => {
                          landOnState.current = true;
                          setView('state');
                        }}
                      >
                        Show state
                      </Button>
                      <Button size="sm" variant="outline" icon={RotateCcwIcon} onClick={retry}>
                        Try again
                      </Button>
                    </div>
                  </EmptyState>
                </div>
              )}
            >
              <Inspector frame={frame} selectedNode={null} />
            </PanelBoundary>
          )
        )}
      </div>
    </div>
  );
}
