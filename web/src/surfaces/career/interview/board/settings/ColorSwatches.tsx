import { IDEA_COLOR_OPTIONS } from '../IdeaNodeTopPanel';

export interface SwatchOption<T extends string> {
  id: T;
  label: string;
  hex: string;
}

export function ColorSwatches<T extends string>({
  label,
  value,
  disabled,
  onChange,
  allowDefault,
  options,
}: {
  label: string;
  value: T | undefined;
  disabled?: boolean | undefined;
  onChange: (color: T | undefined) => void;
  /** Offer "Catalog default" (clears the override). */
  allowDefault?: boolean | undefined;
  options?: readonly SwatchOption<T>[] | undefined;
}) {
  const palette = (options ?? IDEA_COLOR_OPTIONS) as readonly SwatchOption<T>[];
  return (
    <div className="idea-settings__swatches" role="group" aria-label={label}>
      {allowDefault ? (
        <button
          tabIndex={disabled ? -1 : 0}
          type="button"
          className="idea-settings__swatch idea-settings__swatch--auto"
          aria-pressed={!value}
          aria-label={`${label}: catalog default`}
          title="Catalog default"
          disabled={disabled}
          onClick={() => onChange(undefined)}
        >
          A
        </button>
      ) : null}
      {palette.map((option) => (
        <button
          tabIndex={disabled ? -1 : 0}
          key={option.id}
          type="button"
          className="idea-settings__swatch"
          aria-pressed={value === option.id}
          aria-label={`${label}: ${option.label}`}
          title={option.label}
          style={{ backgroundColor: option.hex }}
          disabled={disabled}
          onClick={() => onChange(option.id)}
        />
      ))}
    </div>
  );
}
