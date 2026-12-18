import type { KeyboardEvent } from 'react';
import { BookA, Check, Lightbulb, ListChecks, Loader2, Sparkles, Type } from 'lucide-react';
import type { MemoryAlphabetMode } from '@/lib/navigation/memoryAlphabetRoute';
import type {
  MemoryAlphabetChoiceApi,
  MemoryAlphabetLanguage,
} from '@/store/user-prefs/memoryAlphabetPrefs';
import {
  rovingIndex,
  saveButtonLabel,
  saveStateLabel,
  type StudioText,
} from './memoryAlphabetContentModel';
import { ProLockGlyph } from '@linearbits/design/components/ProLockBadge';
import { AppHeaderPageBar, useAppHeaderPageBarInHeader } from '@/shell/AppHeaderContext';
import { prefetchPanel } from './MemoryAlphabetContentPanels';
import { ALL_PEGS } from './pegs';

interface MemoryAlphabetContentHeaderProps {
  t: StudioText;
  language: MemoryAlphabetLanguage;
  onLanguageChange: (value: string) => void;
  mode: MemoryAlphabetMode;
  /** Switches tabs from a click or the keyboard. */
  onModeChange: (mode: MemoryAlphabetMode) => void;
  total: number;
  saveStatus: MemoryAlphabetChoiceApi['saveStatus'];
  isSignedIn: boolean;
  requiresPro: boolean;
  /** Saving needs sign-in or Pro, and that answer is in: Save wears the lock. */
  saveLocked: boolean;
  draftsDirty: boolean;
  busy: boolean;
  saveDisabled: boolean;
  onSave: () => void;
  embedded?: boolean;
}

/**
 * The studio's tabs, progress, language and Save. Inside the app header they
 * ride in its page bar; embedded inside `/learn/memory` or without a header they keep their own bar.
 */
export function MemoryAlphabetContentHeader({
  t,
  language,
  onLanguageChange,
  mode,
  onModeChange,
  total,
  saveStatus,
  isSignedIn,
  requiresPro,
  saveLocked,
  draftsDirty,
  busy,
  saveDisabled,
  onSave,
  embedded = false,
}: MemoryAlphabetContentHeaderProps) {
  const modes = [
    { id: 'build', label: t.build, icon: BookA },
    { id: 'stories', label: t.stories, icon: Sparkles },
    { id: 'spell', label: t.spell, icon: Type },
    { id: 'drill', label: t.drill, icon: Lightbulb },
    { id: 'rules', label: t.rules, icon: ListChecks },
  ] as const;
  const moveTab = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const next = rovingIndex(event.key, index, modes.length, language === 'ar', true);
    if (next === null) return;
    event.preventDefault();
    onModeChange(modes[next]!.id);
    document.getElementById(`alphabet-tab-${modes[next]!.id}`)?.focus();
  };
  const saveState = saveStateLabel(t, saveStatus, isSignedIn, draftsDirty);
  const inHeader = useAppHeaderPageBarInHeader() && !embedded;
  const dir = language === 'ar' ? 'rtl' : 'ltr';

  const controls = (
    <>
      <div className="mas-tabs" role="tablist" aria-label={t.title}>
        {modes.map(({ id, label, icon: Icon }, index) => (
          <button
            key={id}
            id={`alphabet-tab-${id}`}
            data-mode={id}
            role="tab"
            aria-selected={mode === id}
            aria-controls={`alphabet-panel-${id}`}
            tabIndex={mode === id ? 0 : -1}
            onKeyDown={(event) => moveTab(event, index)}
            title={label}
            onPointerEnter={() => prefetchPanel(id)}
            onFocus={() => prefetchPanel(id)}
            onClick={() => onModeChange(id)}
          >
            <Icon aria-hidden />
            <span>{label}</span>
          </button>
        ))}
      </div>
      <div className="mas-bar-meta">
        <div className="mas-completion">
          <span>
            <strong>{total}</strong>
            <span className="mas-completion-total">/{ALL_PEGS.length}</span>
          </span>
          <progress aria-label={t.countLabel} max={ALL_PEGS.length} value={total} />
        </div>
        <span className="mas-save-state" aria-live="polite">
          {saveState === null ? (
            <>
              <Check aria-hidden />
              {t.saved}
            </>
          ) : (
            saveState
          )}
        </span>
        <label className="mas-language">
          <span className="sr-only">{t.language}</span>
          <select
            aria-label={t.language}
            value={language}
            onChange={(event) => onLanguageChange(event.currentTarget.value)}
          >
            <option value="en">English</option>
            <option value="es">Español</option>
            <option value="fr">Français</option>
            <option value="ar">العربية</option>
          </select>
        </label>
        <button className="mas-button mas-button--primary" onClick={onSave} disabled={saveDisabled}>
          {busy ? (
            <Loader2 className="mas-spin" aria-hidden />
          ) : (
            <ProLockGlyph locked={saveLocked}>
              <Check aria-hidden />
            </ProLockGlyph>
          )}
          <span>{requiresPro ? t.proSave : saveButtonLabel(t, saveStatus, isSignedIn)}</span>
        </button>
      </div>
    </>
  );

  if (!inHeader) {
    return (
      <header className="mas-bar">
        <div className="mas-brand">
          <span>
            <BookA aria-hidden />
          </span>
          <h1>{t.title}</h1>
        </div>
        {controls}
      </header>
    );
  }
  return (
    <>
      <h1 className="mas-clip">{t.title}</h1>
      <AppHeaderPageBar className="ma-chrome">
        <div className="mas-bar" data-placement="header" lang={language} dir={dir}>
          {controls}
        </div>
      </AppHeaderPageBar>
    </>
  );
}
