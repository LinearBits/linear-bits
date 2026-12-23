import { createContext, useContext, type ReactNode } from 'react';
import type { MemoryAlphabetLanguage } from '@/store/user-prefs/memoryAlphabetPrefs';
import { MEMORY_ALPHABET_LOCALE_STRINGS as STRINGS } from './memoryAlphabetLocaleStrings';
import type { PegSystem } from './pegs';

type PegKind = 'number' | 'letter';
type RailTab = 'build' | 'spell' | 'drill' | 'rules';

interface PegRuleText {
  title: string;
  detail: string;
}

interface PegRuleCueText extends PegRuleText {
  action: string;
}

export interface MemoryAlphabetLocaleStrings {
  language: MemoryAlphabetLanguage;
  direction: 'ltr' | 'rtl';
  properNameLanguage?: 'en';
  kind: Readonly<Record<PegKind, string>>;
  system: Readonly<Record<PegSystem, string>>;
  splitter: {
    label: string;
    value: (percent: number) => string;
  };
  board: {
    title: Readonly<Record<PegKind, string>>;
    chosenCount: (chosen: number, total: number) => string;
    tileLabel: (kind: string, label: string, chosen?: string) => string;
    chosen: string;
    fit: string;
  };
  inspector: {
    label: string;
    previous: string;
    next: string;
    position: (index: number, total: number) => string;
    surprise: string;
    surpriseLabel: (kind: string, symbol: string) => string;
    emptyTitle: string;
    emptyHint: (symbol: string) => string;
    clear: (symbol: string) => string;
    picturesFor: (kind: string, symbol: string) => string;
    optionLabel: (name: string, system: string) => string;
  };
  rail: {
    label: string;
    tab: Readonly<Record<RailTab, string>>;
    locked: (count: number) => string;
  };
  rules: {
    label: string;
    title: string;
    items: readonly [PegRuleText, PegRuleText, PegRuleText, PegRuleText, PegRuleText];
    progress: (chosen: number, total: number) => string;
    cue: {
      start: PegRuleCueText;
      unlock: (remaining: number) => PegRuleCueText;
      practice: (chosen: number) => PegRuleCueText;
      complete: PegRuleCueText;
    };
  };
  speller: {
    label: string;
    inputLabel: string;
    placeholder: string;
    space: string;
    picture: (character: string, name: string) => string;
    missingPicture: (character: string) => string;
    missing: (count: number) => string;
    complete: string;
    empty: string;
  };
  drill: {
    label: string;
    locked: (count: number) => string;
    intro: (count: number) => string;
    start: string;
    score: (right: number, asked: number) => string;
    right: string;
    streak: string;
    best: (best: number) => string;
    reset: string;
    picturePrompt: readonly [before: string, after: string];
    pegPrompt: string;
    pictureGroup: (symbol: string) => string;
    pegGroup: string;
    pegChoice: (symbol: string) => string;
    verdict: (correct: boolean, symbol: string, name: string) => string;
    next: string;
  };
}

const MemoryAlphabetLocaleContext = createContext<MemoryAlphabetLocaleStrings>(STRINGS.en);

export function MemoryAlphabetLocaleProvider({
  language,
  children,
}: {
  language: MemoryAlphabetLanguage;
  children: ReactNode;
}) {
  return (
    <MemoryAlphabetLocaleContext.Provider value={STRINGS[language]}>
      {children}
    </MemoryAlphabetLocaleContext.Provider>
  );
}

export function useMemoryAlphabetLocale(): MemoryAlphabetLocaleStrings {
  return useContext(MemoryAlphabetLocaleContext);
}

export function memoryAlphabetStrings(
  language: MemoryAlphabetLanguage,
): MemoryAlphabetLocaleStrings {
  return STRINGS[language];
}
