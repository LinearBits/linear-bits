import { PanelRightCloseIcon, PanelRightIcon } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { RADIUS_CTRL } from '@/components/shared/nodeui';
import { cn } from '@/lib/utils/cn';
import { CHROME_BTN_MD } from '../../../../shell/chromeMetrics';

/** Single compact toggle button used inside the ProblemCanvasHeader toolbar. */
export function HeaderDockToggle({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  return (
    <Tooltip label={open ? 'Collapse inspector (Cmd+])' : 'Open inspector (Cmd+])'} side="bottom">
      <button
        tabIndex={0}
        type="button"
        onClick={onToggle}
        aria-label={open ? 'Collapse sidebar' : 'Open sidebar'}
        aria-pressed={open}
        className={cn(
          'unified-right-sidebar right-sidebar-rail grid shrink-0 place-items-center text-ink2 transition-colors hover:bg-panel2 hover:text-ink active:scale-95',
          CHROME_BTN_MD,
          RADIUS_CTRL,
          open && 'bg-accentbg text-accent',
        )}
      >
        {open ? (
          <PanelRightCloseIcon className="h-3.5 w-3.5" />
        ) : (
          <PanelRightIcon className="h-3.5 w-3.5" />
        )}
      </button>
    </Tooltip>
  );
}
