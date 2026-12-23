import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { createPortal } from 'react-dom';
import { TagIcon } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { createScrollMovementGuard } from '@/lib/utils/scrollDidMove';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { useItemTagCount } from '@/store/persistence/problemTags';
import { ProblemTagsEditor } from './ProblemTagsEditor';
import { problemTagLabel } from './useProblemMarksAccount';
import { problemMastheadLabeledToolClasses } from './problemMastheadLabeledTool';
import './problem-marks.css';

const PANEL_WIDTH = 264;

type ProblemTagsButtonProps = {
  itemId: string;
  /** `rail` borrows the run study rail's trigger look; `masthead` matches Comments. */
  variant?: 'tool' | 'rail' | 'masthead';
  className?: string;
};

/**
 * Tag-editor trigger + anchored popover. Same light-dismiss contract as the
 * run rail's ToolbarPopover (portal, Escape captured, closes on outside
 * pointer/scroll), but self-styled so it works on pages without typealong.css.
 */
export function ProblemTagsButton(props: ProblemTagsButtonProps) {
  const marksOn = useFeatureFlag('problem_marks');
  if (!marksOn) return null;
  return <ProblemTagsButtonForItem key={props.itemId} {...props} />;
}

function ProblemTagsButtonForItem({ itemId, variant = 'tool', className }: ProblemTagsButtonProps) {
  const count = useItemTagCount(itemId);
  const [open, setOpen] = useState(false);
  const [panelStyle, setPanelStyle] = useState<CSSProperties>({});
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);

  useLayoutEffect(() => {
    if (!open) return;
    const anchor = triggerRef.current?.getBoundingClientRect();
    if (!anchor) return;
    const left = Math.max(
      8,
      Math.min(anchor.right - PANEL_WIDTH, window.innerWidth - PANEL_WIDTH - 8),
    );
    setPanelStyle({ position: 'fixed', top: anchor.bottom + 6, left, width: PANEL_WIDTH });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setOpen(false);
    };
    // Capture phase so Escape closes only this popover, not the host overlay.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      setOpen(false);
    };
    // A fixed panel cannot follow its trigger through scroll — close instead of
    // drifting detached, but let the panel's own contents scroll. A focus
    // scroll that does not move the page must not close the editor.
    const scrollMoved = createScrollMovementGuard([triggerRef.current, panelRef.current]);
    const closeIfOutsidePanel = (event: Event) => {
      if (panelRef.current?.contains(event.target as Node)) return;
      if (scrollMoved(event)) close();
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('resize', close, { passive: true });
    window.addEventListener('scroll', closeIfOutsidePanel, { capture: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('resize', close);
      window.removeEventListener('scroll', closeIfOutsidePanel, true);
    };
  }, [close, open]);

  useFocusTrap(open, panelRef);

  const label = problemTagLabel(count);
  const rail = variant === 'rail';
  const masthead = variant === 'masthead';
  const active = open || count > 0;

  return (
    <>
      <Tooltip label={label} side={rail ? 'left' : 'bottom'} className="shrink-0" disabled={open}>
        <button
          tabIndex={0}
          ref={triggerRef}
          type="button"
          className={cn(
            masthead
              ? problemMastheadLabeledToolClasses(active)
              : rail
                ? 'tal-run__popover-trigger'
                : 'pmk-tool',
            'nodrag nowheel',
            !masthead && active && (rail ? 'tal-run__popover-trigger--active' : 'pmk-tool--on'),
            className,
          )}
          aria-label={label}
          aria-expanded={open}
          onClick={(event) => {
            event.stopPropagation();
            setOpen((current) => !current);
          }}
        >
          <TagIcon aria-hidden />
          {masthead ? <span className="orb-tool__caption">Tags</span> : null}
          {rail ? (
            <span className="tal-run__dock-label" aria-hidden>
              Tags
            </span>
          ) : null}
          {count > 0 ? (
            <span
              className={
                masthead ? 'orb-tool__badge' : rail ? 'tal-run__popover-badge' : 'pmk-tool__badge'
              }
            >
              {count}
            </span>
          ) : null}
        </button>
      </Tooltip>
      {open
        ? createPortal(
            <div
              ref={panelRef}
              className="pmk-pop"
              style={panelStyle}
              role="dialog"
              aria-label="Problem tags"
              // It traps focus like a modal; saying so lets a host dialog's
              // own trap (Quick Scratch) stand aside while focus is in here.
              aria-modal="true"
            >
              <ProblemTagsEditor itemId={itemId} />
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
