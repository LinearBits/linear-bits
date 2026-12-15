import { useMemo } from 'react';
import { CodeLanguageDock } from '@/shell/chrome/CodeLanguageDock';
import { useCodeStudioContent } from '../../hooks/useCodeStudio';

/**
 * In-surface language switcher for studio type-along. Picks among published
 * solution languages; the studio header dropdown still handles method twins.
 */
export function TypeAlongLanguageDock() {
  const { variants, active, setActive } = useCodeStudioContent();
  const languages = useMemo(
    () => [
      ...new Set(variants.map((variant) => (variant.lang ?? '').toLowerCase()).filter(Boolean)),
    ],
    [variants],
  );
  const lang = variants[active]?.lang;

  return (
    <div className="tal-lang-dock nodrag nowheel">
      <CodeLanguageDock
        languages={languages}
        lang={lang}
        variantLang={lang}
        onSelect={(next) => {
          const index = variants.findIndex(
            (variant) => (variant.lang ?? '').toLowerCase() === next.toLowerCase(),
          );
          if (index >= 0) setActive(index);
        }}
      />
    </div>
  );
}
