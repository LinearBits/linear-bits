/** Keyboard reference sheet (More → Keyboard shortcuts): the board's keys, for host and guest alike. */
import { KeyboardIcon } from 'lucide-react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { KeyboardShortcut } from '@linearbits/design/ui/ChromePolish';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { boardShortcutGroups } from '../board/IdeaBoardInfoPopover';
import { ConsoleSheet } from './overlays';
import { StudioMetaLabel } from '@/shell/studioPrimitives';
import { setStudioOverlay, useStudioField } from './studioStore';

export function ShortcutsSheet() {
  const runtime = useAppRuntime();
  const overlay = useStudioField('overlay');
  const open = overlay === 'shortcuts';
  return (
    <ConsoleSheet
      open={open}
      onClose={() => setStudioOverlay(null, runtime)}
      icon={KeyboardIcon}
      title="Keyboard shortcuts"
      description="Work the board without leaving the keyboard"
      width="w-[min(94vw,22rem)]"
    >
      {open ? (
        <div className="space-y-4" data-testid="studio-shortcuts">
          {boardShortcutGroups().map((group) => (
            <div key={group.title} className="space-y-1">
              <StudioMetaLabel>{group.title}</StudioMetaLabel>
              <ul className="divide-y divide-border/60 rounded-theme border border-border">
                {group.items.map((item) => (
                  <li key={item.label} className="flex items-center gap-2 px-2.5 py-1.5">
                    <span className={cn('min-w-0 flex-1 text-ink2', chromeText.sm)}>
                      {item.label}
                    </span>
                    <span className="flex shrink-0 items-center gap-1">
                      {item.keys.map((combo, idx) => (
                        <span key={combo.join('+')} className="inline-flex items-center gap-1">
                          {idx > 0 ? <span className="text-[10px] text-ink3">/</span> : null}
                          <KeyboardShortcut keys={combo} variant="keycaps" />
                        </span>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <p className={cn('text-muted-foreground', chromeText['2xs'])}>
            Shortcuts pause while you type, and inside an interviewer tool card.
          </p>
        </div>
      ) : null}
    </ConsoleSheet>
  );
}
