import { useState, type ReactNode } from 'react';
import { CircleIcon, LockIcon, TypeIcon, UnlockIcon } from 'lucide-react';
import { useBoardStore, useBoard } from '@/surfaces/collaboration/board';
import { cn } from '@/lib/utils/cn';
import { PANEL_TITLE_MAX } from '@/store/canvas-layout';
import { useWorkspaceNavigation } from '@/store/workspace';
import { useCanModifyCanvas } from '@/lib/canvas/canvasActions';
import { useCanvasCollabOptional } from '@/surfaces/collaboration/collab/canvasCollabContext';
import { ACCENTS } from '../layout/layout';
import type { PanelFlowNode, PanelNodeData } from '@/lib/canvas/panelFlowTypes';
import { resolvePanelKind } from '@/core/panelAliases';
import { patchPanelStyle, type PanelCornerStyle, type PanelStylePatch } from '../nodes/panelStyle';
import { Btn, RADIUS_CTRL } from '@/components/shared/nodeui';
import { chromeText } from '../../../../shell/chromeUi';
import { InsField, InsGrid, InsSection, InsSelect } from './inspectorUi';

export { useHasSelectedPanel } from '../nodes/useHasSelectedPanel';

const FILL_SWATCHES: { v: string | undefined; label: string }[] = [
  { v: undefined, label: 'Default' },
  { v: 'var(--surface-2)', label: 'Alt' },
  { v: 'var(--accent-bg)', label: 'Tint' },
  { v: 'transparent', label: 'Clear' },
];

const SIZE_MIN = 120;
const SIZE_MAX = 4000;

const CORNER_OPTIONS: { v: PanelCornerStyle; label: string }[] = [
  { v: 'theme', label: 'Theme' },
  { v: 'sharp', label: 'Sharp' },
  { v: 'soft', label: 'Soft' },
  { v: 'round', label: 'Round' },
];

const sameSelectedPanel = (a: PanelFlowNode | null, b: PanelFlowNode | null): boolean => {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.id === b.id &&
    a.width === b.width &&
    a.height === b.height &&
    a.measured?.width === b.measured?.width &&
    a.measured?.height === b.measured?.height &&
    a.data === b.data
  );
};

function useSelectedPanel(): PanelFlowNode | null {
  // useBoardStore re-runs selectors on every store tick — including the viewport
  // transform on each pan/zoom frame. Select the id (a primitive) with an
  // allocation-free loop (same shape as useHasSelectedPanel), then resolve the
  // node object separately, so canvas interaction doesn't allocate an array
  // and re-render this panel 60×/s.
  const selectedId = useBoardStore((s) => {
    let found: string | null = null;
    let count = 0;
    for (const node of s.nodes) {
      if (!node.selected || node.type !== 'panel') continue;
      count += 1;
      if (count > 1) return null;
      found = node.id;
    }
    return count === 1 ? found : null;
  });
  // Read the selected panel from `nodes` (full payload) rather than the stripped
  // lookup used for overlays. sameSelectedPanel ignores position-only drag ticks.
  return useBoardStore(
    (s) =>
      selectedId
        ? ((s.nodes.find((n) => n.id === selectedId) as PanelFlowNode | undefined) ?? null)
        : null,
    sameSelectedPanel,
  );
}

function PanelSwatches({
  label,
  value,
  readOnly,
  onChange,
}: {
  label: 'Accent' | 'Stroke';
  value?: string | undefined;
  readOnly: boolean;
  onChange: (value: string | undefined) => void;
}) {
  return (
    <div
      className={cn(
        label === 'Accent' ? 'node-properties__accents' : 'node-properties__swatches',
        'flex flex-wrap items-center gap-1',
      )}
      role="group"
      aria-label={label}
    >
      {ACCENTS.map((color) => {
        const active = value === color;
        return (
          <button
            tabIndex={readOnly ? -1 : 0}
            key={color}
            type="button"
            disabled={readOnly}
            aria-label={`${label} ${color}`}
            aria-pressed={active}
            title={active ? `Clear ${label.toLowerCase()}` : `${label} ${color}`}
            onClick={() => onChange(active ? undefined : color)}
            className={cn(
              'node-properties__swatch nodrag grid size-7 place-items-center rounded-md border transition-colors focus-visible:outline-accent disabled:cursor-default pointer-coarse:size-11',
              active
                ? 'border-accent bg-accentbg ring-1 ring-accent'
                : 'border-transparent enabled:hover:border-edge2 enabled:hover:bg-panel2',
            )}
          >
            <span
              aria-hidden
              className="size-4 rounded-full ring-1 ring-edge pointer-coarse:size-5"
              style={{ background: color }}
            />
          </button>
        );
      })}
    </div>
  );
}

export function NodePropertiesBody() {
  const node = useSelectedPanel();
  const { setNodes } = useBoard();
  const { mode } = useWorkspaceNavigation();
  const canModifyCanvas = useCanModifyCanvas();
  const collab = useCanvasCollabOptional();

  if (!node) {
    return (
      <p
        className={cn(
          'node-properties-empty px-[var(--hpad)] leading-snug text-ink3',
          chromeText.sm,
        )}
      >
        Select a panel on the canvas to edit its title, accent, lock, size, and colors.
      </p>
    );
  }

  const data = node.data as PanelNodeData;
  const style = data.style ?? {};
  // A seat that may not change the board (a spectator, a guest without move
  // rights) gets a read-only inspector. In a live room a panel's lock is the
  // host's: a guest who may move panels must not unlock a host-locked one.
  const readOnly = !!data.locked || !canModifyCanvas;
  const canToggleLock = canModifyCanvas && (!collab?.isCollaborating || collab.isHost);
  const rawKind = data.kind ?? '';
  const kind = resolvePanelKind(rawKind) || rawKind;
  // The fit-to-content observer overrides width/height on auto-sized nodes, so
  // numeric editing only sticks where that observer is off (resizable nodes).
  const manualSize =
    (kind === 'workbench' && mode === 'visualize') ||
    (kind === 'viz' && mode === 'visualize') ||
    kind === 'code' ||
    kind === 'scratch' ||
    kind === 'build' ||
    kind === 'run';
  const resizable = !readOnly && manualSize;
  const w = Math.round(node.measured?.width ?? node.width ?? 0);
  const h = Math.round(node.measured?.height ?? node.height ?? 0);
  const opacity = style.opacity ?? 100;

  const patch = (p: PanelStylePatch) => {
    if (readOnly) return;
    setNodes((nds) =>
      nds.map((n) => {
        if (n.id !== node.id) return n;
        const d = n.data as PanelNodeData;
        return { ...n, data: { ...d, style: patchPanelStyle(d.style, p) } };
      }),
    );
  };

  const setSize = (key: 'width' | 'height', raw: string) => {
    if (readOnly) return;
    const v = Number(raw);
    if (!Number.isFinite(v) || v <= 0) return;
    const clamped = Math.max(SIZE_MIN, Math.min(SIZE_MAX, Math.round(v)));
    setNodes((nds) => nds.map((n) => (n.id === node.id ? { ...n, [key]: clamped } : n)));
  };

  const reset = () => {
    if (readOnly) return;
    setNodes((nds) =>
      nds.map((n) => {
        if (n.id !== node.id) return n;
        const d = n.data as PanelNodeData;
        const { style: _removed, ...rest } = d;
        return { ...n, data: rest };
      }),
    );
  };

  const patchData = (p: Partial<PanelNodeData>) => {
    if (readOnly) return;
    setNodes((nds) =>
      nds.map((n) =>
        n.id === node.id ? { ...n, data: { ...(n.data as PanelNodeData), ...p } } : n,
      ),
    );
  };

  const toggleLock = () => {
    if (!canToggleLock) return;
    const next = !data.locked;
    setNodes((nds) =>
      nds.map((n) =>
        n.id === node.id
          ? { ...n, draggable: !next, data: { ...(n.data as PanelNodeData), locked: next } }
          : n,
      ),
    );
  };

  const setAccent = (accent: string | undefined) => {
    if (readOnly) return;
    setNodes((nds) =>
      nds.map((n) => {
        if (n.id !== node.id) return n;
        const { accent: _previous, ...rest } = n.data as PanelNodeData;
        return { ...n, data: accent ? { ...rest, accent } : rest };
      }),
    );
  };

  return (
    <div className="node-properties flex flex-col gap-3 px-[var(--hpad)] pb-1">
      <div className="node-properties__head flex flex-wrap items-center gap-1.5 rounded-md border border-edge bg-panel2 px-2 py-2">
        <span
          className="node-properties__accent h-2 w-2 shrink-0 rounded-full"
          style={{ background: style.stroke ?? data.accent ?? 'var(--accent)' }}
        />
        <span
          className={cn(
            'node-properties__title min-w-0 flex-1 basis-20 break-words font-semibold text-ink',
            chromeText.sm,
          )}
        >
          {data.title || kind}
        </span>
        {readOnly ? (
          <span
            className={cn(
              'node-properties__locked inline-flex shrink-0 items-center gap-1 rounded-md border border-edge bg-panel px-1.5 py-0.5 font-medium text-ink2',
              chromeText.xs,
            )}
          >
            <LockIcon aria-hidden className="size-3" />
            {data.locked ? 'Locked' : 'Read only'}
          </span>
        ) : null}
      </div>
      {readOnly ? (
        <p className={cn('leading-relaxed text-ink2', chromeText.sm)}>
          {!canModifyCanvas
            ? 'You can inspect this panel. Your current access does not allow changes.'
            : canToggleLock
              ? 'Unlock the panel to edit it.'
              : 'Only the host can unlock this panel.'}
        </p>
      ) : null}

      <InsSection title="Panel">
        <PanelTitleField
          key={node.id}
          title={data.title || kind}
          readOnly={readOnly}
          onCommit={(title) => patchData({ title, customTitle: true })}
        />
        <PanelSwatches
          label="Accent"
          value={data.accent}
          readOnly={readOnly}
          onChange={setAccent}
        />
        <Btn
          variant="ghost"
          size="sm"
          aria-pressed={!!data.locked}
          title={data.locked ? 'Unlock panel' : 'Lock panel — no moving, resizing, or deleting'}
          icon={
            data.locked ? (
              <UnlockIcon className="h-3.5 w-3.5" />
            ) : (
              <LockIcon className="h-3.5 w-3.5" />
            )
          }
          disabled={!canToggleLock}
          onClick={toggleLock}
        >
          {data.locked ? 'Unlock panel' : 'Lock panel'}
        </Btn>
      </InsSection>

      <InsSection
        title="Dimensions"
        right={
          !manualSize ? <span className={cn('text-ink2', chromeText.xs)}>Auto-sized</span> : null
        }
      >
        <InsGrid>
          {resizable ? (
            <DraftNumberField
              key={`${node.id}-width`}
              icon="W"
              value={w || ''}
              unit="px"
              min={SIZE_MIN}
              max={SIZE_MAX}
              title="Width"
              onApply={(v) => setSize('width', v)}
            />
          ) : (
            <InsField icon="W" type="number" value={w || ''} unit="px" readOnly title="Width" />
          )}
          {resizable ? (
            <DraftNumberField
              key={`${node.id}-height`}
              icon="H"
              value={h || ''}
              unit="px"
              min={SIZE_MIN}
              max={SIZE_MAX}
              title="Height"
              onApply={(v) => setSize('height', v)}
            />
          ) : (
            <InsField icon="H" type="number" value={h || ''} unit="px" readOnly title="Height" />
          )}
        </InsGrid>
      </InsSection>

      <InsSection title="Appearance">
        <InsGrid>
          <DraftNumberField
            key={`${node.id}-opacity`}
            icon={<CircleIcon />}
            min={20}
            max={100}
            step={5}
            value={opacity}
            unit="%"
            readOnly={readOnly}
            title="Opacity"
            onApply={(v) => patch({ opacity: Math.min(100, Math.max(20, Number(v) || 100)) })}
          />
          <InsSelect<PanelCornerStyle>
            label="Corners"
            value={(style.corners ?? 'theme') as PanelCornerStyle}
            options={CORNER_OPTIONS}
            disabled={readOnly}
            onChange={(c) => patch(c === 'theme' ? { corners: undefined } : { corners: c })}
          />
        </InsGrid>
        <input
          type="range"
          min={20}
          max={100}
          step={5}
          value={opacity}
          disabled={readOnly}
          onChange={(e) => patch({ opacity: Number(e.target.value) })}
          aria-valuetext={`${opacity}%`}
          className="node-properties__range nodrag mt-0.5 min-h-7 w-full accent-[var(--accent)] pointer-coarse:min-h-11"
          aria-label="Opacity"
        />
      </InsSection>

      <InsSection title="Stroke">
        <PanelSwatches
          label="Stroke"
          value={style.stroke}
          readOnly={readOnly}
          onChange={(stroke) => patch({ stroke })}
        />
      </InsSection>

      <InsSection title="Fill">
        <div role="group" aria-label="Fill" className="node-properties__fills flex flex-wrap gap-1">
          {FILL_SWATCHES.map((f) => {
            const active = (style.fill ?? undefined) === f.v;
            return (
              <button
                tabIndex={readOnly ? -1 : 0}
                key={f.label}
                type="button"
                disabled={readOnly}
                aria-pressed={active}
                onClick={() => patch(f.v ? { fill: f.v } : { fill: undefined })}
                className={cn(
                  `border px-1.5 py-0.5 font-medium transition-colors ${RADIUS_CTRL}`,
                  chromeText.xs,
                  'node-properties__fill min-h-8 focus-visible:outline-accent pointer-coarse:min-h-11',
                  active
                    ? 'node-properties__fill--active border-accent bg-accentbg text-accent'
                    : 'border-edge text-ink2 hover:text-ink',
                )}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </InsSection>

      <Btn variant="ghost" size="sm" disabled={readOnly || !data.style} onClick={reset}>
        Reset appearance
      </Btn>
    </div>
  );
}

/**
 * A number typed digit by digit passes through out-of-range values ("5" on the
 * way to "500"). Clamping each keystroke rewrote the field under the caret, so
 * in-range values apply live and the rest wait for blur or Enter.
 */
function DraftNumberField({
  value,
  min,
  max,
  onApply,
  ...field
}: {
  icon: ReactNode;
  value: number | '';
  min: number;
  max: number;
  step?: number;
  unit: ReactNode;
  readOnly?: boolean;
  title: string;
  onApply: (raw: string) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <InsField
      {...field}
      type="number"
      min={min}
      max={max}
      value={draft ?? value}
      onChange={(raw) => {
        setDraft(raw);
        const v = Number(raw);
        if (raw.trim() && v >= min && v <= max) onApply(raw);
      }}
      onCommit={() => {
        if (draft !== null && draft.trim()) onApply(draft);
        setDraft(null);
      }}
    />
  );
}

function PanelTitleField({
  title,
  readOnly,
  onCommit,
}: {
  title: string;
  readOnly: boolean;
  onCommit: (title: string) => void;
}) {
  const [draft, setDraft] = useState(title);
  const [editing, setEditing] = useState(false);
  const value = editing ? draft : title;
  return (
    <InsField
      icon={<TypeIcon />}
      value={value}
      readOnly={readOnly}
      title="Panel title"
      onChange={(v) => {
        setEditing(true);
        setDraft(v.slice(0, PANEL_TITLE_MAX));
      }}
      onCommit={() => {
        setEditing(false);
        const next = draft.trim();
        if (editing && next && next !== title) onCommit(next);
      }}
    />
  );
}
