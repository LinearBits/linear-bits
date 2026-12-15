import { useMemo } from 'react';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@linearbits/design/ui/chromeTypography';
import { RADIUS_CTRL } from '@linearbits/design/ui/typography';
import { groupLanguages, type LanguageMeta } from '@/lib/editor/languageCatalog';

export interface LanguageDropdownProps {
  readonly languages: readonly LanguageMeta[];
  readonly value: string;
  readonly onChange: (id: string) => void;
  readonly disabled?: boolean;
  readonly grouped?: boolean;
  readonly className?: string;
  readonly ariaLabel?: string;
}

/**
 * Grouped native select — compact language picker for toolbars and editor chrome.
 */
export function LanguageDropdown({
  languages,
  value,
  onChange,
  disabled,
  grouped = true,
  className,
  ariaLabel = 'Language',
}: LanguageDropdownProps) {
  const groups = useMemo(() => {
    if (!grouped) {
      return [
        {
          family: { id: 'other' as const, label: 'Languages', hint: '' },
          langs: languages,
        },
      ];
    }
    return groupLanguages(languages);
  }, [grouped, languages]);

  if (languages.length < 2) return null;

  return (
    <select
      value={value}
      disabled={disabled}
      aria-label={ariaLabel}
      onChange={(e) => onChange(e.target.value)}
      className={cn(
        'language-dropdown nodrag min-w-0 max-w-full cursor-pointer border border-edge bg-panel2 px-2 py-1 text-ink outline-none',
        'focus:border-accent focus:ring-2 focus:ring-accent/20',
        'disabled:cursor-not-allowed disabled:opacity-50',
        RADIUS_CTRL,
        chromeText.xs,
        className,
      )}
    >
      {groups.map((group) =>
        grouped && groups.length > 1 ? (
          <optgroup key={group.family.id} label={`${group.family.label} · ${group.family.hint}`}>
            {group.langs.map((lang) => (
              <option key={lang.id} value={lang.id}>
                {lang.title} — {lang.subtitle}
              </option>
            ))}
          </optgroup>
        ) : (
          group.langs.map((lang) => (
            <option key={lang.id} value={lang.id}>
              {lang.title} — {lang.subtitle}
            </option>
          ))
        ),
      )}
    </select>
  );
}
