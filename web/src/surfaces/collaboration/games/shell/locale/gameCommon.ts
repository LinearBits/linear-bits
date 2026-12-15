import type { GameLocale } from './types';

/** Shared string keys duplicated across per-game locale files. */
export type GameCommonStrings = Readonly<{
  you: string;
  partner: string;
  playAgain: string;
  spectating: string;
  versus: string;
  shortSeconds: (seconds: number) => string;
}>;

const COMMON: Record<GameLocale, GameCommonStrings> = {
  en: {
    you: 'You',
    partner: 'Player two',
    playAgain: 'Run it back',
    spectating: 'Spectating',
    versus: 'vs',
    shortSeconds: (seconds) => `${seconds}s`,
  },
  ar: {
    you: 'أنت',
    partner: 'اللاعب الثاني',
    playAgain: 'ابدأ جولة جديدة',
    spectating: 'تشاهد',
    versus: 'ضد',
    shortSeconds: (seconds) => `${seconds} ث`,
  },
};

/** Canonical shared game strings for a locale. Spread into per-game string tables. */
export function getGameCommonStrings(locale: GameLocale): GameCommonStrings {
  return COMMON[locale];
}
