import type { ReactNode } from 'react';
import { Maximize2Icon, Minimize2Icon, RotateCcwIcon, WandSparklesIcon } from 'lucide-react';
import { ShortcutTooltip } from '@linearbits/design/ui/ShortcutTooltip';
import { cn } from '@/lib/utils/cn';

function BarTool({
  label,
  keys,
  icon,
  pressed,
  onClick,
}: {
  label: string;
  keys?: readonly string[];
  icon: ReactNode;
  pressed?: boolean;
  onClick: () => void;
}) {
  return (
    <ShortcutTooltip label={label} keys={keys} side="bottom">
      <button
        tabIndex={0}
        type="button"
        className={cn('tal-run__bar-tool', pressed && 'tal-run__bar-tool--active')}
        aria-label={label}
        aria-pressed={pressed}
        onClick={onClick}
      >
        {icon}
      </button>
    </ShortcutTooltip>
  );
}

/** One-press actions on the code itself, beside the launch group. */
export function RunBarTools({
  focusMode,
  onFormat,
  onReset,
  onToggleFocusMode,
}: {
  focusMode: boolean;
  onFormat: () => void;
  onReset: () => void;
  onToggleFocusMode: () => void;
}) {
  return (
    <div className="tal-run__bar-tools" role="group" aria-label="Code actions">
      <BarTool
        label="Format code"
        keys={['mod', 'shift', 'f']}
        icon={<WandSparklesIcon aria-hidden />}
        onClick={onFormat}
      />
      <BarTool
        label="Reset to starter code"
        icon={<RotateCcwIcon aria-hidden />}
        onClick={onReset}
      />
      <BarTool
        label={focusMode ? 'Exit focus mode' : 'Enter focus mode'}
        {...(focusMode ? { keys: ['escape'] } : {})}
        icon={focusMode ? <Minimize2Icon aria-hidden /> : <Maximize2Icon aria-hidden />}
        pressed={focusMode}
        onClick={onToggleFocusMode}
      />
    </div>
  );
}
