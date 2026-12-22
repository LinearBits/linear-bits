import { useCallback } from 'react';
import {
  ContrastIcon,
  DownloadIcon,
  FocusIcon,
  GaugeIcon,
  Grid3x3Icon,
  LockIcon,
  MapIcon,
  MaximizeIcon,
  Maximize2Icon,
  MinusIcon,
  MoonIcon,
  PlusIcon,
  SunIcon,
  UnlockIcon,
} from 'lucide-react';
import { useBoard, useBoardStore } from '@/surfaces/collaboration/board';
import {
  GRID_GAP_MAX,
  GRID_GAP_MIN,
  patchCanvasDisplayPrefs,
  useCanvasPrefs,
} from '@/store/canvas-layout';
import { useWorkspaceAppearance, useWorkspaceChrome } from '@/store/workspace';
import { useToast } from '@/shell/ToastProvider';
import { Toggle } from '@/components/shared/Toggle';
import { Field, RADIUS_CTRL } from '@/components/shared/nodeui';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { colorBlindPaletteStateTitle } from '@/lib/chrome/appearanceLabels';
import { useCanvasStatic } from '../CanvasContext';
import { exportCanvasPng } from '../widgets/builtins';

const ZOOM_PRESETS = [0.5, 0.75, 1, 1.25, 1.5] as const;
const ZOOM_MIN = 0.2;
const ZOOM_MAX = 1.75;

function exportCanvasAsJson(
  filename: string,
  nodes: readonly unknown[],
  edges: readonly unknown[],
): boolean {
  try {
    const blob = new Blob([JSON.stringify({ version: 1, nodes, edges }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${filename || 'linear-canvas'}.json`;
    a.click();
    URL.revokeObjectURL(url);
    return true;
  } catch {
    return false;
  }
}

export function RightSidebarViewControls({
  locked = false,
  onToggleLock,
}: {
  locked?: boolean | undefined;
  onToggleLock?: (() => void) | undefined;
}) {
  const board = useBoard();
  const prefs = useCanvasPrefs();
  const { item } = useCanvasStatic();
  const { push: pushToast } = useToast();
  const { theme, setTheme, density, cycleDensity, palette, setPalette } = useWorkspaceAppearance();
  const { focusCanvas, toggleFocusCanvas, requestFitCanvas } = useWorkspaceChrome();

  const zoom = useBoardStore((s) => {
    const t = (s as { transform?: readonly [number, number, number] }).transform;
    return t && Number.isFinite(t[2]) && t[2] > 0 ? t[2] : 1;
  });
  const selCount = useBoardStore((s) =>
    s.nodes.reduce((n, node) => n + (node.selected ? 1 : 0), 0),
  );

  const setZoomLevel = useCallback(
    (next: number) => {
      const clamped = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, next));
      const rf = board as unknown as {
        zoomTo?: (z: number, opts?: { duration?: number }) => void;
      };
      rf.zoomTo?.(clamped, { duration: 120 });
    },
    [board],
  );

  const fitSelection = useCallback(() => {
    const selected = board.getNodes().filter((n) => n.selected);
    if (!selected.length) {
      requestFitCanvas();
      return;
    }
    void board.fitView({ nodes: selected, padding: 0.2, duration: 220 });
  }, [board, requestFitCanvas]);

  const handleExportPng = () => {
    void exportCanvasPng(item.id).then((ok) => {
      if (!ok) pushToast("Couldn't export the canvas as PNG.", 'bad');
    });
  };

  const handleExportJson = () => {
    const ok = exportCanvasAsJson(item.id, board.getNodes(), board.getEdges());
    if (ok) pushToast('Canvas JSON exported.', 'good');
    else pushToast("Couldn't export canvas JSON.", 'bad');
  };

  const btnCls = cn(
    'inline-flex h-7 items-center justify-center gap-1 border border-edge bg-panel px-2 font-medium text-ink2 transition-colors hover:border-accent/60 hover:bg-panel2 hover:text-ink active:scale-[0.97] disabled:opacity-40',
    RADIUS_CTRL,
    chromeText.xs,
  );

  return (
    <div className="flex flex-col gap-2.5 px-[var(--hpad)]">
      <Field label="Zoom" dense>
        <div className="flex items-center gap-1.5">
          <button
            tabIndex={0}
            type="button"
            aria-label="Zoom out"
            className={cn(btnCls, 'w-7 px-0')}
            disabled={zoom <= ZOOM_MIN + 0.01}
            onClick={() => setZoomLevel(zoom - 0.15)}
          >
            <MinusIcon className="h-3 w-3" />
          </button>
          <input
            type="range"
            min={Math.round(ZOOM_MIN * 100)}
            max={Math.round(ZOOM_MAX * 100)}
            step={5}
            value={Math.round(zoom * 100)}
            aria-label="Canvas zoom level"
            aria-valuetext={`${Math.round(zoom * 100)}%`}
            onChange={(e) => setZoomLevel(Number(e.target.value) / 100)}
            className="h-1.5 flex-1 cursor-pointer accent-[var(--accent)]"
          />
          <span
            className={cn(
              'w-9 shrink-0 text-right font-mono tabular-nums text-ink2',
              chromeText.xs,
            )}
          >
            {Math.round(zoom * 100)}%
          </span>
          <button
            tabIndex={0}
            type="button"
            aria-label="Zoom in"
            className={cn(btnCls, 'w-7 px-0')}
            disabled={zoom >= ZOOM_MAX - 0.01}
            onClick={() => setZoomLevel(zoom + 0.15)}
          >
            <PlusIcon className="h-3 w-3" />
          </button>
        </div>
        <div className="mt-1 grid grid-cols-5 gap-0.5">
          {ZOOM_PRESETS.map((preset) => {
            const active = Math.abs(zoom - preset) < 0.03;
            return (
              <button
                tabIndex={0}
                key={preset}
                type="button"
                aria-pressed={active}
                onClick={() => setZoomLevel(preset)}
                className={cn(
                  'h-6 rounded border font-mono tabular-nums transition-colors',
                  chromeText.tight,
                  active
                    ? 'border-accent bg-accentbg text-accent font-semibold'
                    : 'border-edge bg-panel text-ink3 hover:bg-panel2 hover:text-ink',
                )}
              >
                {Math.round(preset * 100)}%
              </button>
            );
          })}
        </div>
      </Field>

      <div className="grid grid-cols-2 gap-1">
        <button tabIndex={0} type="button" className={btnCls} onClick={requestFitCanvas}>
          <MaximizeIcon className="h-3 w-3" />
          Fit all
        </button>
        <button
          tabIndex={0}
          type="button"
          className={btnCls}
          onClick={fitSelection}
          disabled={selCount === 0}
        >
          <FocusIcon className="h-3 w-3" />
          Fit selection{selCount > 0 ? ` (${selCount})` : ''}
        </button>
        <button
          tabIndex={0}
          type="button"
          className={cn(btnCls, focusCanvas && 'border-accent bg-accentbg text-accent')}
          aria-pressed={focusCanvas}
          onClick={toggleFocusCanvas}
        >
          <Maximize2Icon className="h-3 w-3" />
          Focus
        </button>
        {onToggleLock ? (
          <button
            tabIndex={0}
            type="button"
            className={cn(btnCls, locked && 'border-accent bg-accentbg text-accent')}
            aria-pressed={locked}
            onClick={onToggleLock}
          >
            {locked ? <LockIcon className="h-3 w-3" /> : <UnlockIcon className="h-3 w-3" />}
            {locked ? 'Locked' : 'Lock'}
          </button>
        ) : null}
      </div>

      <div className="-mx-1 flex flex-col">
        <Toggle
          label="Show minimap"
          dense
          checked={prefs.minimap}
          onChange={(minimap) => patchCanvasDisplayPrefs({ minimap })}
        />
      </div>

      <Field label="Grid spacing" dense>
        <div className="flex items-center gap-2">
          <Grid3x3Icon className="h-3 w-3 shrink-0 text-ink3" aria-hidden />
          <input
            type="range"
            min={GRID_GAP_MIN}
            max={GRID_GAP_MAX}
            step={2}
            value={prefs.gridGap}
            aria-label="Grid spacing"
            aria-valuetext={`${prefs.gridGap}px`}
            onChange={(e) => patchCanvasDisplayPrefs({ gridGap: Number(e.target.value) })}
            className="h-1.5 flex-1 cursor-pointer accent-[var(--accent)]"
          />
          <span
            className={cn(
              'w-8 shrink-0 text-right font-mono tabular-nums text-ink2',
              chromeText.xs,
            )}
          >
            {prefs.gridGap}px
          </span>
        </div>
      </Field>

      <Field label="Display" dense>
        <div className="grid grid-cols-3 gap-1">
          <button
            tabIndex={0}
            type="button"
            className={btnCls}
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          >
            {theme === 'dark' ? <SunIcon className="h-3 w-3" /> : <MoonIcon className="h-3 w-3" />}
            {theme === 'dark' ? 'Light' : 'Dark'}
          </button>
          <button
            tabIndex={0}
            type="button"
            className={cn(btnCls, density === 'ultra' && 'border-accent bg-accentbg text-accent')}
            onClick={cycleDensity}
            title={`Density: ${density}`}
          >
            <GaugeIcon className="h-3 w-3" />
            {density === 'ultra' ? 'Ultra' : 'Dense'}
          </button>
          <button
            tabIndex={0}
            type="button"
            className={cn(btnCls, palette === 'cb' && 'border-accent bg-accentbg text-accent')}
            onClick={() => setPalette(palette === 'cb' ? 'default' : 'cb')}
            title={colorBlindPaletteStateTitle(palette === 'cb')}
          >
            <ContrastIcon className="h-3 w-3" />
            {palette === 'cb' ? 'CB' : 'Color'}
          </button>
        </div>
      </Field>

      <Field label="Export" dense>
        <div className="grid grid-cols-2 gap-1">
          <button tabIndex={0} type="button" className={btnCls} onClick={handleExportPng}>
            <DownloadIcon className="h-3 w-3" />
            PNG
          </button>
          <button tabIndex={0} type="button" className={btnCls} onClick={handleExportJson}>
            <MapIcon className="h-3 w-3" />
            JSON
          </button>
        </div>
      </Field>
    </div>
  );
}
