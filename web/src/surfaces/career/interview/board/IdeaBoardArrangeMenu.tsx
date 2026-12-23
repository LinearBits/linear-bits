/**
 * Arrange tools for a multi-selection (the selection bar's Arrange button):
 * align edges / centers, distribute evenly, tidy into a grid. The Figma keys
 * work while two or more cards are selected and the board is on screen:
 * ⌥A ⌥H ⌥D align left / center / right, ⌥W ⌥V ⌥S top / middle / bottom,
 * ⌥⇧H ⌥⇧V distribute, ⌥T tidy up.
 */
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlignCenterHorizontalIcon,
  AlignCenterVerticalIcon,
  AlignEndHorizontalIcon,
  AlignEndVerticalIcon,
  AlignHorizontalDistributeCenterIcon,
  AlignStartHorizontalIcon,
  AlignStartVerticalIcon,
  AlignVerticalDistributeCenterIcon,
  LayoutGridIcon,
  type LucideIcon,
} from 'lucide-react';
import type { Point, Rect } from './ideaBoardGeometry';
import { alignRects, distributeRects, tidyRects, type AlignMode } from './ideaBoardSnap';
import { formatKeys, useChromeMenu } from './IdeaBoardInfoPopover';
import { MenuItem, menuKeyDown } from './IdeaNodeActionMenu';
import './idea-board-nav.css';

type Item = { id: string; rect: Rect };
type Tool = {
  id: string;
  label: string;
  keys: string;
  code: string;
  shift?: boolean;
  icon: LucideIcon;
  run: (items: Item[]) => Map<string, Point>;
  min: number;
  /** Menu group: a divider runs between groups. */
  group: 'align' | 'distribute' | 'tidy';
};

const align = (mode: AlignMode) => (items: Item[]) => alignRects(items, mode);

const ARRANGE_TOOLS: readonly Tool[] = [
  {
    id: 'left',
    label: 'Align left',
    keys: '⌥A',
    code: 'KeyA',
    icon: AlignStartVerticalIcon,
    run: align('left'),
    min: 2,
    group: 'align',
  },
  {
    id: 'center',
    label: 'Align center',
    keys: '⌥H',
    code: 'KeyH',
    icon: AlignCenterVerticalIcon,
    run: align('center'),
    min: 2,
    group: 'align',
  },
  {
    id: 'right',
    label: 'Align right',
    keys: '⌥D',
    code: 'KeyD',
    icon: AlignEndVerticalIcon,
    run: align('right'),
    min: 2,
    group: 'align',
  },
  {
    id: 'top',
    label: 'Align top',
    keys: '⌥W',
    code: 'KeyW',
    icon: AlignStartHorizontalIcon,
    run: align('top'),
    min: 2,
    group: 'align',
  },
  {
    id: 'middle',
    label: 'Align middle',
    keys: '⌥V',
    code: 'KeyV',
    icon: AlignCenterHorizontalIcon,
    run: align('middle'),
    min: 2,
    group: 'align',
  },
  {
    id: 'bottom',
    label: 'Align bottom',
    keys: '⌥S',
    code: 'KeyS',
    icon: AlignEndHorizontalIcon,
    run: align('bottom'),
    min: 2,
    group: 'align',
  },
  {
    id: 'distribute-x',
    label: 'Distribute horizontally',
    keys: '⌥⇧H',
    code: 'KeyH',
    shift: true,
    icon: AlignHorizontalDistributeCenterIcon,
    run: (items) => distributeRects(items, 'x'),
    min: 3,
    group: 'distribute',
  },
  {
    id: 'distribute-y',
    label: 'Distribute vertically',
    keys: '⌥⇧V',
    code: 'KeyV',
    shift: true,
    icon: AlignVerticalDistributeCenterIcon,
    run: (items) => distributeRects(items, 'y'),
    min: 3,
    group: 'distribute',
  },
  {
    id: 'tidy',
    label: 'Tidy up',
    keys: '⌥T',
    code: 'KeyT',
    icon: LayoutGridIcon,
    run: (items) => tidyRects(items),
    min: 2,
    group: 'tidy',
  },
];

const TYPING = 'input, textarea, select, [contenteditable="true"]';
/** The board is off screen (Tools view, presenting) or this menu is hidden. */
const OFF_SCREEN =
  '[hidden], [aria-hidden="true"], .idea-board--inactive, .idea-board[data-presenting]';

export function IdeaBoardArrangeMenu({
  items,
  onArrange,
}: {
  /** The selected cards' live rects. */
  items: () => Item[];
  /** One undo step for the whole move set. */
  onArrange: (moves: Map<string, Point>) => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLSpanElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLSpanElement>(null);
  const close = useChromeMenu(open, () => setOpen(false), menuRef, buttonRef);
  // The selection bar lives in the zoomed, clipped world layer: a menu inside
  // it shrank and grew with the zoom, was cut off at the stage edge and sat
  // under the board chrome. It opens on the page instead, under the button,
  // kept inside the viewport.
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    if (!open) {
      setPlace(null);
      return;
    }
    const fit = () => {
      const anchor = buttonRef.current?.getBoundingClientRect();
      const menu = menuRef.current?.getBoundingClientRect();
      if (!anchor || !menu) return;
      const pad = 8;
      const left = Math.max(
        pad,
        Math.min(
          window.innerWidth - menu.width - pad,
          anchor.left + anchor.width / 2 - menu.width / 2,
        ),
      );
      let top = anchor.bottom + 8;
      if (top + menu.height > window.innerHeight - pad) {
        top = Math.max(pad, anchor.top - menu.height - 8);
      }
      setPlace((current) =>
        current && current.left === left && current.top === top ? current : { left, top },
      );
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [open]);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const onArrangeRef = useRef(onArrange);
  onArrangeRef.current = onArrange;
  const count = items().length;

  const run = (tool: Tool) => {
    const selected = itemsRef.current();
    if (selected.length < tool.min) return;
    const moves = tool.run(selected);
    if (moves.size) onArrangeRef.current(moves);
  };
  const runRef = useRef(run);
  runRef.current = run;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!event.altKey || event.metaKey || event.ctrlKey || event.defaultPrevented) return;
      const target = event.target as Element | null;
      if (target instanceof Element && target.closest(TYPING)) return;
      const root = rootRef.current;
      if (!root?.isConnected || root.closest(OFF_SCREEN)) return;
      const tool = ARRANGE_TOOLS.find(
        (item) => item.code === event.code && !!item.shift === event.shiftKey,
      );
      if (!tool) return;
      event.preventDefault();
      runRef.current(tool);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <span className="idea-arrange" ref={rootRef}>
      <button
        tabIndex={0}
        ref={buttonRef}
        type="button"
        title="Align, distribute, tidy up"
        aria-label="Arrange selection"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <AlignStartVerticalIcon size={13} />
      </button>
      {open && typeof document !== 'undefined'
        ? createPortal(
            <span
              ref={menuRef}
              className="idea-menu idea-arrange__menu nodrag"
              role="menu"
              aria-label="Arrange"
              style={place ? { left: place.left, top: place.top } : { left: 0, top: 0, opacity: 0 }}
              onKeyDown={(event) => {
                menuKeyDown(event);
                // The menu's keys are its own, not board shortcuts.
                event.stopPropagation();
              }}
            >
              {ARRANGE_TOOLS.map((tool, index) => {
                const Icon = tool.icon;
                const divider = index > 0 && ARRANGE_TOOLS[index - 1]!.group !== tool.group;
                return (
                  <Fragment key={tool.id}>
                    {divider ? <span className="idea-arrange__divider" role="separator" /> : null}
                    <MenuItem
                      icon={<Icon size={14} aria-hidden />}
                      label={tool.label}
                      shortcut={formatKeys(tool.keys)}
                      disabled={count < tool.min}
                      onSelect={() => {
                        close();
                        run(tool);
                      }}
                    />
                  </Fragment>
                );
              })}
            </span>,
            document.body,
          )
        : null}
    </span>
  );
}
