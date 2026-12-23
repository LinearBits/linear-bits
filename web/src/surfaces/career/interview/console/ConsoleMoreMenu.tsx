/**
 * The transport's single overflow: keyboard shortcuts and console settings.
 * Everything here is occasional, so it stays one click away instead of two
 * buttons wide. (Board layout and export live on the board itself.)
 */
import { useState } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { KeyboardIcon, MoreHorizontalIcon, SlidersHorizontalIcon } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { ConsolePopover } from './overlays';
import { toggleStudioOverlay } from './studioStore';

const CONSOLE_MENU_ROW =
  'flex w-full items-center gap-2 rounded-theme px-2 py-1.5 text-left text-ink2 transition-colors hover:bg-muted hover:text-ink';

export function ConsoleMoreMenu() {
  const runtime = useAppRuntime();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <div className="relative shrink-0">
      <Tooltip label="More — shortcuts, settings">
        <button
          tabIndex={0}
          type="button"
          aria-label="More board options"
          aria-haspopup="dialog"
          aria-expanded={open}
          data-testid="console-more-trigger"
          onClick={() => setOpen((value) => !value)}
          className={cn(
            'grid size-7 place-items-center rounded-lg border border-transparent text-muted-foreground transition-colors hover:border-border hover:bg-muted hover:text-ink',
            open && 'bg-muted text-ink',
          )}
        >
          <MoreHorizontalIcon className="h-3.5 w-3.5" />
        </button>
      </Tooltip>
      <ConsolePopover
        open={open}
        onClose={close}
        align="right"
        width="w-60"
        label="More board options"
      >
        <div className="flex flex-col gap-0.5">
          <button
            tabIndex={0}
            type="button"
            onClick={() => {
              close();
              toggleStudioOverlay('shortcuts', runtime);
            }}
            className={cn(CONSOLE_MENU_ROW, chromeText.sm)}
          >
            <KeyboardIcon className="h-3.5 w-3.5 text-muted-foreground" />
            Keyboard shortcuts
          </button>
          <button
            tabIndex={0}
            type="button"
            data-testid="console-settings-trigger"
            onClick={() => {
              close();
              toggleStudioOverlay('settings', runtime);
            }}
            className={cn(CONSOLE_MENU_ROW, chromeText.sm)}
          >
            <SlidersHorizontalIcon className="h-3.5 w-3.5 text-muted-foreground" />
            Console settings
          </button>
        </div>
      </ConsolePopover>
    </div>
  );
}
