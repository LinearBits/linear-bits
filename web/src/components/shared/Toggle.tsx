import * as Switch from '@radix-ui/react-switch';
import { chromeText } from '@linearbits/design/ui/chromeTypography';
import { cn } from '@/lib/utils/cn';

export function Toggle({
  checked,
  onChange,
  label,
  hint,
  dense,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  hint?: string;
  dense?: boolean;
}) {
  return (
    <label
      className={cn(
        'shell-toggle flex cursor-pointer items-center justify-between gap-2 px-[var(--hpad)] hover:bg-panel2',
        dense ? 'shell-toggle--dense py-0.5' : 'py-1.5',
      )}
    >
      <span className="shell-toggle__copy min-w-0">
        <span
          className={cn(
            'shell-toggle__label block text-ink',
            dense ? chromeText.sm : chromeText.base,
          )}
        >
          {label}
        </span>
        {hint && (
          <span className={cn(chromeText.sm, 'chrome-hint block truncate text-ink3')} title={hint}>
            {hint}
          </span>
        )}
      </span>
      <Switch.Root
        checked={checked}
        onCheckedChange={onChange}
        className={cn(
          'shell-toggle__switch relative shrink-0 rounded-full bg-surface-300 border border-border-control outline-none transition-colors data-[state=checked]:border-accent data-[state=checked]:bg-accent',
          dense ? 'h-4 w-7' : 'h-[18px] w-8',
        )}
      >
        <Switch.Thumb
          className={cn(
            'shell-toggle__thumb block rounded-full bg-surface shadow-sm transition-transform duration-200 will-change-transform dark:bg-ink data-[state=checked]:bg-accent-contrast dark:data-[state=checked]:bg-accent-contrast',
            dense
              ? 'h-3 w-3 translate-x-[2px] data-[state=checked]:translate-x-3.5'
              : 'h-3.5 w-3.5 translate-x-[2px] data-[state=checked]:translate-x-4',
          )}
        />
      </Switch.Root>
    </label>
  );
}
