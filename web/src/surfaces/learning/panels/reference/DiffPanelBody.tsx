import { useState } from 'react';
import { Columns2Icon, GitCompareIcon } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { JsonBlock } from '@/components/code/JsonBlock';
import { frameChangedFromPrevious, diffFrameStates } from '@/lib/canvas/frameDiff';
import { useWorkspaceCanvasAdd, useWorkspaceChrome } from '@/store/workspace';
import {
  setHighlightFrameChanges,
  useHighlightFrameChanges,
} from '../shared/highlightFrameChanges';

import {
  useCanvasFrame,
  useCanvasStatic,
  Banner,
  ControlsAccordion,
  EmptyState,
  Pill,
  nodeText,
} from '@/surfaces/collaboration/canvas';
import { MiniTabs } from '@/components/shared/nodeui';
import { ReplayContent } from '../visualize/ReplayPanelBody';
import { InspectorPaneContent } from '../visualize/InspectorPanelBody';
import { WatchPanelBody } from './WatchPanelBody';

type InspectorTab = 'steps' | 'diff' | 'watch' | 'element';

const INSPECTOR_TABS: { v: InspectorTab; label: string }[] = [
  { v: 'steps', label: 'Steps' },
  { v: 'diff', label: 'Diff' },
  { v: 'watch', label: 'Watch' },
  { v: 'element', label: 'Element' },
];

/**
 * Merged "Inspector" panel (kind `diff`, absorbs watch + replay). Tabbed:
 * Steps (replay caption + move log) · Diff (frame delta) · Watch (numeric
 * sparklines). Node id stays `diff` — `inspector` collides with the legacy
 * viz-fold migration. The right-rail Replay widget is unchanged.
 */
export function DiffPanelBody() {
  const [active, setActive] = useState<InspectorTab>('diff');
  return (
    <div className="reference-panel reference-panel--inspector flex min-h-0 flex-1 flex-col gap-2 overflow-hidden">
      <div className="reference-panel__tabs shrink-0">
        <MiniTabs
          value={active}
          options={INSPECTOR_TABS}
          onChange={setActive}
          label="Inspector view"
        />
      </div>
      <div className="reference-panel__section flex min-h-0 flex-1 flex-col overflow-auto">
        {active === 'steps' && <ReplayContent columns={2} />}
        {active === 'diff' && <DiffContent />}
        {active === 'watch' && <WatchPanelBody />}
        {active === 'element' && <InspectorPaneContent />}
      </div>
    </div>
  );
}

/** #20 Frame diff: which parts of the state changed this step. */
function DiffContent() {
  const { frames, player } = useCanvasFrame();
  const { plugin } = useCanvasStatic();
  const { setSidePanelTab } = useWorkspaceChrome();
  const canvasAdd = useWorkspaceCanvasAdd();
  const highlightChanges = useHighlightFrameChanges();
  const i = player.index;
  const cur = (frames[i]?.state ?? {}) as Record<string, unknown>;
  const prev = i > 0 ? ((frames[i - 1]?.state ?? {}) as Record<string, unknown>) : null;
  const changed = prev ? diffFrameStates(prev, cur).filter((k) => k in cur) : [];
  const deltaFromPrev =
    highlightChanges && i > 0 && frameChangedFromPrevious(frames[i - 1], frames[i]);

  const toggleHighlight = () => setHighlightFrameChanges(!highlightChanges);

  const openDualCompare = () => {
    canvasAdd?.onAddKind('compare');
    setSidePanelTab('compare');
  };

  return (
    <div className="reference-panel reference-panel--diff flex flex-col">
      <ControlsAccordion
        title="This step"
        className="border-t-0"
        right={
          <Tooltip label="Compare captions and state keys to the previous frame" side="left">
            <button
              tabIndex={0}
              type="button"
              onClick={toggleHighlight}
              className={cn(
                'rounded-full border px-2 py-0.5 text-[length:var(--fs-tight)] transition-colors',
                highlightChanges
                  ? 'border-accent/50 bg-accentbg/40 text-accent'
                  : 'border-edge text-ink3 hover:text-ink',
              )}
              aria-label="Highlight changes — compare captions and state keys to the previous frame"
              aria-pressed={highlightChanges}
            >
              Highlight changes
            </button>
          </Tooltip>
        }
      >
        <div className={cn('reference-step-note font-mono leading-snug text-ink', nodeText.base)}>
          {frames[i]?.move.note}
        </div>
        {deltaFromPrev && (
          <span className="mt-1 inline-flex w-fit items-center rounded-full border border-accent/40 bg-accentbg/40 px-1.5 py-px font-mono text-[length:var(--fs-tight)] text-accent">
            Δ from previous
          </span>
        )}
      </ControlsAccordion>

      {plugin.inputs.length >= 2 && (
        <ControlsAccordion title="Dual compare">
          <p className={cn('mb-2 leading-snug text-ink3', nodeText.xs)}>
            Side-by-side boards for two inputs of this plugin, synced to one scrubber.
          </p>
          <button
            tabIndex={0}
            type="button"
            onClick={openDualCompare}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border border-accent/40 bg-accentbg/40 px-2 py-1 text-accent transition hover:bg-accentbg',
              nodeText.xs,
            )}
          >
            <Columns2Icon className="h-3.5 w-3.5" />
            Open dual compare
          </button>
        </ControlsAccordion>
      )}

      {i === 0 ? (
        <EmptyState
          icon={<GitCompareIcon className="h-5 w-5" />}
          title="First frame"
          hint="Nothing to compare against yet."
        />
      ) : changed.length === 0 ? (
        <EmptyState
          icon={<GitCompareIcon className="h-5 w-5" />}
          title="Nothing changed"
          hint="This step mutated no state fields."
        />
      ) : (
        <ControlsAccordion title="Changed fields" right={<Pill>{changed.length}</Pill>}>
          <div className="reference-panel__stack flex flex-col gap-1.5">
            {changed.map((k) => (
              <Banner key={k} tone="accent" label={k}>
                <div className="reference-diff-pair flex flex-col gap-1.5">
                  <div>
                    <p className={cn('mb-0.5 text-bad', nodeText.xs)}>Before</p>
                    <JsonBlock value={prev![k]} size="xs" variant="nested" maxHeight="120px" />
                  </div>
                  <div>
                    <p className={cn('mb-0.5 text-good', nodeText.xs)}>After</p>
                    <JsonBlock value={cur[k]} size="xs" variant="nested" maxHeight="120px" />
                  </div>
                </div>
              </Banner>
            ))}
          </div>
        </ControlsAccordion>
      )}
    </div>
  );
}
