import { useState } from 'react';
import { CheckIcon, FlagIcon, PinIcon, type LucideIcon } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { ConsolePopover } from '../console/overlays';
import { toolkitTool, type ToolkitToolId } from '../toolkit/toolkitCatalog';
import {
  requestToolPanel,
  unpinTool,
  useRailAvailable,
  useSharedRailPins,
  useToolRailPrefs,
} from './boardToolRail';
import { setCuePinned, useCuePinned } from './pinnedToolsStore';
import type { BoardView } from './BoardViewSwitch';

/** The studio's interviewer tools; they pin to the board's tool rail. */
const RAIL_ITEMS: readonly ToolkitToolId[] = ['timer', 'questions', 'notes', 'rubric'];

interface PinItem {
  id: string;
  label: string;
  hint: string;
  icon: LucideIcon;
  active: boolean;
  /** Pinned for everyone by the host: only the host unpins it. */
  locked?: boolean;
  toggle: () => void;
}

/**
 * One checklist of the studio tools to keep at hand on the board: toolkit
 * tools pin to the board's tool rail (right edge), the question cue docks
 * under the board. Both live on the board only, so the menu hides on Tools,
 * where every tool is already full size.
 */
export function PinMenu({ boardView, className }: { boardView: BoardView; className?: string }) {
  const railPins = useToolRailPrefs().pins;
  const sharedPins = useSharedRailPins();
  // A viewer the rail is hidden from (a candidate, stage mode) pins the cue only.
  const railAvailable = useRailAvailable();
  const cuePinned = useCuePinned();
  const [open, setOpen] = useState(false);
  if (boardView === 'tools') return null;

  const items: PinItem[] = [
    ...(railAvailable ? RAIL_ITEMS : []).map((tool): PinItem => {
      const config = toolkitTool(tool)!;
      const personal = railPins.includes(tool);
      const locked = !personal && sharedPins.includes(tool);
      return {
        id: tool,
        label: config.title,
        hint: locked ? 'Pinned for everyone by the host' : config.eyebrow,
        icon: config.icon,
        active: personal || locked,
        locked,
        toggle: () => (personal ? unpinTool(tool) : requestToolPanel(tool, { pin: true })),
      };
    }),
    {
      id: 'cue',
      label: 'Question cue',
      hint: 'The question you are asking now',
      icon: FlagIcon,
      active: cuePinned,
      toggle: () => setCuePinned(!cuePinned),
    },
  ];
  const count = items.filter((item) => item.active).length;
  const removable = items.filter((item) => item.active && !item.locked).length;
  const unpinAll = () => {
    RAIL_ITEMS.forEach(unpinTool);
    setCuePinned(false);
  };

  return (
    <div className={cn('pin-menu relative shrink-0', className)}>
      <Tooltip label="Pin session tools to the board">
        <button
          tabIndex={0}
          type="button"
          aria-label={count > 0 ? `Pin tools (${count} pinned)` : 'Pin tools'}
          aria-haspopup="dialog"
          aria-expanded={open}
          data-testid="pin-menu-trigger"
          onClick={() => setOpen((value) => !value)}
          className={cn(
            'pin-menu__trigger relative grid size-7 place-items-center rounded-lg border border-transparent text-muted-foreground transition-colors hover:border-border hover:bg-muted hover:text-ink',
            (open || count > 0) && 'bg-muted text-ink',
          )}
        >
          <PinIcon className="h-3.5 w-3.5" />
          {count > 0 ? (
            <span
              aria-hidden
              className="pin-menu__count absolute -right-1 -top-1 grid h-3.5 min-w-3.5 place-items-center rounded-full bg-primary px-0.5 text-[length:var(--fs-2xs)] font-bold leading-none text-primary-foreground"
            >
              {count}
            </span>
          ) : null}
        </button>
      </Tooltip>
      <ConsolePopover
        open={open}
        onClose={() => setOpen(false)}
        align="right"
        width="w-64"
        label="Pin tools"
      >
        <div className="flex flex-col gap-1">
          <p className={cn('px-1 text-muted-foreground', chromeText['2xs'])}>
            Tools pin to the rail at the board&apos;s right edge; the cue docks under the board.
          </p>
          <div role="group" aria-label="Pinned tools" className="flex flex-col gap-0.5">
            {items.map(({ id, label, hint, icon: Icon, active, locked, toggle }) => (
              <button
                tabIndex={locked ? -1 : 0}
                key={id}
                type="button"
                aria-pressed={active}
                aria-label={`Pin ${label}`}
                disabled={locked}
                onClick={toggle}
                className={cn(
                  'flex w-full items-center gap-2 rounded-theme px-2 py-1.5 text-left transition-colors hover:bg-muted disabled:cursor-default disabled:hover:bg-transparent',
                  active ? 'text-ink' : 'text-ink2',
                )}
              >
                <Icon
                  className={cn(
                    'h-3.5 w-3.5 shrink-0',
                    active ? 'text-primary' : 'text-muted-foreground',
                  )}
                />
                <span className="min-w-0 flex-1">
                  <span className={cn('block font-medium', chromeText.sm)}>{label}</span>
                  <span className={cn('block truncate text-muted-foreground', chromeText['2xs'])}>
                    {hint}
                  </span>
                </span>
                <span
                  aria-hidden
                  className={cn(
                    'grid size-4 shrink-0 place-items-center rounded border',
                    active ? 'border-primary bg-primary text-primary-foreground' : 'border-border',
                  )}
                >
                  {active ? <CheckIcon className="h-3 w-3" /> : null}
                </span>
              </button>
            ))}
          </div>
          <div className="border-t border-border pt-1">
            <button
              tabIndex={0}
              type="button"
              disabled={removable === 0}
              onClick={unpinAll}
              className={cn(
                'w-full rounded-theme px-2 py-1.5 text-left text-ink2 transition-colors hover:bg-muted hover:text-ink disabled:pointer-events-none disabled:opacity-50',
                chromeText.sm,
              )}
            >
              Unpin all
            </button>
          </div>
        </div>
      </ConsolePopover>
    </div>
  );
}
