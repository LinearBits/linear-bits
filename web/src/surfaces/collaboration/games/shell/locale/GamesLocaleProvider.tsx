import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { readStorageText, writeStorageText } from '../../store/persistence';
import { useGameRoom } from '../net/useGameRoom';
import { useSharedStateRef } from '../net/nestedRoomState';
import { getArcadeStrings } from './messages';
import {
  DEFAULT_GAME_LOCALE,
  GAME_LOCALE_KEY,
  isGameLocale,
  localeFromSharedState,
  type GameLocale,
} from './types';

type GamesLocaleContextValue = {
  locale: GameLocale;
  setLocale: (locale: GameLocale) => void;
  isRtl: boolean;
  canChangeLocale: boolean;
};

const GamesLocaleContext = createContext<GamesLocaleContextValue | null>(null);

function readStoredLocale(): GameLocale {
  const stored = readStorageText(GAME_LOCALE_KEY);
  return isGameLocale(stored) ? stored : DEFAULT_GAME_LOCALE;
}

export function GamesLocaleProvider({ children }: { children: ReactNode }) {
  const { sharedState, role, publishState } = useGameRoom();
  const sharedStateRef = useSharedStateRef(sharedState);
  const [localLocale, setLocalLocale] = useState<GameLocale>(readStoredLocale);

  const roomLocale = localeFromSharedState(sharedState);
  const locale = roomLocale ?? localLocale;
  const isRtl = locale === 'ar';
  const canChangeLocale = role !== 'guest' || roomLocale === null;

  const setLocale = useCallback(
    (next: GameLocale) => {
      if (role === 'guest' && roomLocale !== null) return;
      setLocalLocale(next);
      writeStorageText(GAME_LOCALE_KEY, next);
      if (role === 'host') {
        publishState({ ...(sharedStateRef.current as object | null), locale: next });
      }
    },
    [role, publishState, roomLocale, sharedStateRef],
  );

  const value = useMemo(
    () => ({ locale, setLocale, isRtl, canChangeLocale }),
    [locale, setLocale, isRtl, canChangeLocale],
  );

  return <GamesLocaleContext.Provider value={value}>{children}</GamesLocaleContext.Provider>;
}

/** The locale context, or null outside a provider (portaled chrome rendered in tests). */
export function useGamesLocaleOptional(): GamesLocaleContextValue | null {
  return useContext(GamesLocaleContext);
}

export function useGamesLocale(): GamesLocaleContextValue {
  const ctx = useContext(GamesLocaleContext);
  if (!ctx) {
    throw new Error('useGamesLocale must be used within GamesLocaleProvider');
  }
  return ctx;
}

/** Resolved arcade copy for the active games locale. */
export function useArcadeStrings() {
  const { locale } = useGamesLocale();
  return useMemo(() => getArcadeStrings(locale), [locale]);
}
