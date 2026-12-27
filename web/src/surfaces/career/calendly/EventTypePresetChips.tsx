import { cn } from '@/lib/utils/cn';
import { focusRing } from '@linearbits/design/ui/typography';

export interface PresetChip {
  readonly id: string;
  readonly label: string;
  readonly hint?: string | undefined;
  readonly selected: boolean;
}

/** Ready answers under a field. Picking one fills the field, which stays editable. */
export function EventTypePresetChips({
  label,
  chips,
  onPick,
}: {
  readonly label: string;
  readonly chips: readonly PresetChip[];
  readonly onPick: (id: string) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {chips.map((chip) => (
        <button
          tabIndex={0}
          key={chip.id}
          type="button"
          aria-pressed={chip.selected}
          title={chip.hint}
          onClick={() => onPick(chip.id)}
          className={cn(
            focusRing,
            'inline-flex min-h-7 max-w-full items-center rounded-full border px-2.5 text-[12px] transition-colors motion-reduce:transition-none pointer-coarse:min-h-11 pointer-coarse:px-3',
            chip.selected
              ? 'border-accent bg-accent/12 font-medium text-ink'
              : 'border-edge bg-panel text-ink2 hover:border-border-control-hover hover:text-ink',
          )}
        >
          <span className="truncate">{chip.label}</span>
        </button>
      ))}
    </div>
  );
}
