/**
 * The board's navigation pill (bottom-left): a percentage reset and one menu
 * for zoom, fit, grid snap, full window and view history.
 */
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ExpandIcon,
  MagnetIcon,
  MaximizeIcon,
  Maximize2Icon,
  Minimize2Icon,
  MinusIcon,
  PlusIcon,
  ScanSearchIcon,
} from 'lucide-react';
import { IdeaBoardZoomSlider, sliderToZoom, zoomToSlider } from './IdeaBoardZoomSlider';
import { BoardCaret } from './BoardCaret';
import { shortcutFor, useChromeMenu } from './IdeaBoardInfoPopover';
import { MenuItem, menuKeyDown } from './IdeaNodeActionMenu';
import type { BoardCamera } from './useIdeaBoardCamera';
import { fullscreenSupported, type BoardFullWindow } from './useBoardFullWindow';
import './idea-board-nav.css';
import { memoWithLatestHandlers } from './memoWithLatestHandlers';

/**
 * Publishes how far the top action island reaches into the board as
 * `--idea-top-inset`, so the run bar and offers stack under it even when it
 * wraps to two rows on a phone.
 */
function useTopInset(anchorRef: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const root = anchorRef.current?.closest<HTMLElement>('.idea-board');
    const island = root?.querySelector<HTMLElement>('.idea-board__floating-actions');
    if (!root || !island || typeof ResizeObserver === 'undefined') return;
    const update = () => {
      const depth = island.getBoundingClientRect().bottom - root.getBoundingClientRect().top;
      if (depth > 0) root.style.setProperty('--idea-top-inset', `${Math.round(depth)}px`);
    };
    const observer = new ResizeObserver(update);
    observer.observe(island);
    observer.observe(root);
    update();
    return () => {
      observer.disconnect();
      root.style.removeProperty('--idea-top-inset');
    };
  }, [anchorRef]);
}

function IdeaBoardNavControlsView({
  zoom,
  min,
  max,
  onZoom,
  camera,
  fullWindow,
  snap,
  onToggleSnap,
  hasSelection,
}: {
  zoom: number;
  min: number;
  max: number;
  /** Slider drags: instant. */
  onZoom: (zoom: number) => void;
  camera: BoardCamera;
  fullWindow: BoardFullWindow;
  snap: boolean;
  onToggleSnap: () => void;
  hasSelection: boolean;
}) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  useTopInset(buttonRef);
  const close = useChromeMenu(open, () => setOpen(false), menuRef, buttonRef);
  const pick = (fn: () => void) => () => {
    close();
    fn();
  };

  const onMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    menuKeyDown(event);
    // The menu's keys are its own, not board shortcuts.
    event.stopPropagation();
  };

  return (
    <IdeaBoardZoomSlider
      zoom={zoom}
      min={min}
      max={max}
      onZoom={onZoom}
      onStep={camera.zoomStep}
      onFit={camera.fitAll}
      onReset={() => camera.zoomToLevel(1)}
      showRange={false}
      compact
    >
      <button
        tabIndex={0}
        ref={buttonRef}
        type="button"
        className="idea-chrome-icon-btn idea-nav__more"
        aria-label="View options"
        title="View options"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <BoardCaret open={open} />
      </button>
      {open ? (
        <div
          ref={menuRef}
          className="idea-menu idea-nav-menu"
          role="menu"
          aria-label="View options"
          // Takes focus itself when every item is disabled, so Esc and arrows still reach it.
          tabIndex={-1}
          onKeyDown={onMenuKeyDown}
        >
          <div className="idea-nav-menu__zoom" role="group" aria-label="Zoom level">
            <button
              tabIndex={0}
              type="button"
              role="menuitem"
              aria-label="Zoom out"
              disabled={zoom <= min + 1e-6}
              onClick={() => camera.zoomStep(-1)}
            >
              <MinusIcon size={14} aria-hidden />
            </button>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={zoomToSlider(zoom, min, max)}
              aria-label="Zoom level"
              aria-valuetext={`${Math.round(zoom * 100)}%`}
              onChange={(event) => onZoom(sliderToZoom(Number(event.target.value), min, max))}
              onKeyDown={(event) => event.stopPropagation()}
            />
            <button
              tabIndex={0}
              type="button"
              role="menuitem"
              aria-label="Zoom in"
              disabled={zoom >= max - 1e-6}
              onClick={() => camera.zoomStep(1)}
            >
              <PlusIcon size={14} aria-hidden />
            </button>
            <span aria-hidden>{Math.round(zoom * 100)}%</span>
          </div>
          <MenuItem
            icon={<MaximizeIcon size={14} />}
            label="Fit board to screen"
            shortcut={shortcutFor('Fit board')}
            onSelect={pick(camera.fitAll)}
          />
          <MenuItem
            icon={<ScanSearchIcon size={14} />}
            label="Zoom to selection"
            shortcut={shortcutFor('Zoom to selection')}
            disabled={!hasSelection}
            onSelect={pick(() => void camera.fitSelection())}
          />
          <span className="idea-nav-menu__divider" role="separator" />
          <MenuItem
            icon={<ArrowLeftIcon size={14} />}
            label="Previous view"
            shortcut="["
            disabled={!camera.canBack}
            onSelect={pick(camera.back)}
          />
          <MenuItem
            icon={<ArrowRightIcon size={14} />}
            label="Next view"
            shortcut="]"
            disabled={!camera.canForward}
            onSelect={pick(camera.forward)}
          />
          {fullscreenSupported() ? (
            <>
              <span className="idea-nav-menu__divider" role="separator" />
              <MenuItem
                icon={<ExpandIcon size={14} />}
                label="Full screen"
                checked={fullWindow.fullscreen}
                onSelect={pick(fullWindow.toggleFullscreen)}
              />
            </>
          ) : null}
          <span className="idea-nav-menu__divider" role="separator" />
          <MenuItem
            icon={<MagnetIcon size={14} />}
            label="Snap to grid"
            checked={snap}
            onSelect={pick(onToggleSnap)}
          />
          <MenuItem
            icon={fullWindow.on ? <Minimize2Icon size={14} /> : <Maximize2Icon size={14} />}
            label={fullWindow.on ? 'Exit full window' : 'Full window'}
            checked={fullWindow.on}
            onSelect={pick(fullWindow.toggle)}
          />
        </div>
      ) : null}
      {fullWindow.hint ? (
        <span className="idea-nav__hint" role="status">
          Full window · <kbd>Esc</kbd> or <kbd>\</kbd> to exit
        </span>
      ) : null}
    </IdeaBoardZoomSlider>
  );
}

/** Memoised: the surface re-renders on every pan frame; this redraws only when what it shows changes. */
export const IdeaBoardNavControls = memoWithLatestHandlers(IdeaBoardNavControlsView);
