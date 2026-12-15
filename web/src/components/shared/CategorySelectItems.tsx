import { cn } from '@/lib/utils/cn';
import { nodeText } from '@linearbits/design/ui/typography';

export interface SelectCategory<T extends string = string> {
  readonly label: string;
  readonly items: readonly { readonly id: T; readonly label: string; readonly hint?: string }[];
}

/** Reusable grouped select (Strudel category-select-items pattern). */
export function CategorySelectItems<T extends string>({
  categories,
  value,
  onChange,
  placeholder = 'Choose…',
  allowEmpty = true,
}: {
  readonly categories: readonly SelectCategory<T>[];
  readonly value: T | '';
  readonly onChange: (id: T) => void;
  readonly placeholder?: string | null;
  readonly allowEmpty?: boolean;
}) {
  return (
    <select
      value={value}
      onChange={(e) => {
        if (e.target.value) onChange(e.target.value as T);
      }}
      className={cn(
        'category-select nodrag w-full rounded border border-edge bg-panel2 px-2 py-1.5 text-ink outline-none focus:border-accent focus:ring-2 focus:ring-accent/20',
        nodeText.sm,
      )}
    >
      {allowEmpty && placeholder !== null ? <option value="">{placeholder}</option> : null}
      {categories.map((cat) => (
        <optgroup key={cat.label} label={cat.label}>
          {cat.items.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
              {item.hint ? ` — ${item.hint}` : ''}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}
