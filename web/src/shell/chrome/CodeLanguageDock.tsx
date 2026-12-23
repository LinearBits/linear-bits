import { LockIcon } from 'lucide-react';
import { microCodingLogoByLanguage } from '@/content/microCodingLogos';
import { cn } from '@/lib/utils/cn';
import { resolveLanguageMeta } from '@/lib/editor/languageCatalog';
import './codeLanguageDock.css';

function langLabel(candidate: string) {
  return resolveLanguageMeta(candidate).short.toUpperCase();
}

function sameLang(a: string | undefined, b: string | undefined) {
  return (a ?? '').toLowerCase() === (b ?? '').toLowerCase();
}

function LanguageMark({ lang }: Readonly<{ lang: string }>) {
  const Logo = microCodingLogoByLanguage(lang);
  return Logo ? <Logo /> : <>{langLabel(lang)}</>;
}

/**
 * Logo buttons for the languages a surface actually has. Hosts position the
 * dock; this control only paints the switcher (or a single-language mark).
 */
export function CodeLanguageDock({
  languages,
  lang,
  variantLang,
  onSelect,
  lockedLanguages = [],
  className,
}: Readonly<{
  languages: readonly string[];
  lang: string | undefined;
  variantLang?: string | undefined;
  onSelect: (lang: string) => void;
  lockedLanguages?: readonly string[];
  className?: string;
}>) {
  const marks =
    languages.length > 1 ? (
      <div className="code-lang-dock__langs" role="group" aria-label="Language">
        {languages.map((candidate) => (
          <button
            tabIndex={0}
            key={candidate}
            type="button"
            aria-pressed={sameLang(candidate, lang)}
            aria-label={`${langLabel(candidate)}${lockedLanguages.includes(candidate) ? ' — Pro' : ''}`}
            title={`${resolveLanguageMeta(candidate).title}${lockedLanguages.includes(candidate) ? ' — Pro' : ''}`}
            onClick={() => onSelect(candidate)}
          >
            <LanguageMark lang={candidate} />
            {lockedLanguages.includes(candidate) ? (
              <LockIcon className="code-lang-dock__lock" aria-hidden="true" />
            ) : null}
          </button>
        ))}
      </div>
    ) : variantLang ? (
      <span className="code-lang-dock__tag" title={resolveLanguageMeta(variantLang).title}>
        <LanguageMark lang={variantLang} />
      </span>
    ) : null;
  if (!marks) return null;
  return <div className={cn('code-lang-dock', className)}>{marks}</div>;
}
