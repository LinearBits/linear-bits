import { plural } from '@/lib/utils/plural';
import type { GameLocale } from '../../locale';
import type { CompatLabel } from './logic';

export type WyrStrings = {
  title: string;
  tagline: string;
  wouldYouRather: string;
  pickOne: string;
  waitingFor: (name: string) => string;
  matched: string;
  noMatch: string;
  matchCount: (n: number) => string;
  scoreLabel: string;
  playAgain: string;
  finalTitle: (matches: number, total: number) => string;
  compat: Record<CompatLabel, string>;
  optionA: string;
  optionB: string;
  chooseCategoriesTitle: string;
  chooseCategoriesHint: string;
  allCategories: string;
  startGame: string;
  partner: string;
  spectatorWaiting: string;
  answered: (done: number, total: number) => string;
  orLabel: string;
  /** Tag beside the option you picked. */
  pickedTag: string;
  /** What guests see while the host picks the categories. */
  hostChoosing: string;
  /** Under the heart meter: matched rounds out of all of them. */
  matchesOf: (matched: number, total: number) => string;
};

const STRINGS: Record<GameLocale, WyrStrings> = {
  en: {
    title: 'Would You Rather?',
    tagline: 'Two impossible choices — which do you pick, and does your partner agree?',
    wouldYouRather: 'Would you rather…',
    pickOne: 'Tap to pick your answer!',
    waitingFor: (name) => `Waiting for ${name}…`,
    matched: 'You matched! 💞',
    noMatch: 'You differ — interesting! ✨',
    matchCount: (n) => `${n} matched`,
    scoreLabel: 'Score',
    playAgain: 'Play again',
    finalTitle: (matches, total) => `You matched on ${matches} of ${total}!`,
    compat: {
      soulmates: 'You two are soulmates 💑',
      wellMatched: "You're pretty well matched 💫",
      beautyInDifference: 'Opposites attract — beautiful! ✨',
    },
    optionA: 'Option A',
    optionB: 'Option B',
    chooseCategoriesTitle: 'Pick your vibe',
    chooseCategoriesHint: 'Choose which kinds of questions you want. Leave all off for a mix!',
    allCategories: 'Mix of everything',
    startGame: 'Start game',
    partner: 'Partner',
    spectatorWaiting: 'Waiting for players to begin…',
    answered: (done, total) => `${done}/${total} answered`,
    orLabel: 'OR',
    pickedTag: 'Picked',
    hostChoosing: 'Host is choosing the vibe…',
    matchesOf: (matched, total) => `${matched} / ${total} ${plural(total, 'match', 'matches')}`,
  },
  ar: {
    title: 'ماذا تفضل؟',
    tagline: 'خياران مستحيلان — ماذا تختار، وهل يتفق شريكك؟',
    wouldYouRather: 'هل تفضل…',
    pickOne: 'اضغط لاختيار إجابتك!',
    waitingFor: (name) => `بانتظار ${name}…`,
    matched: 'تطابقتم! 💞',
    noMatch: 'اختلفتم — مثير! ✨',
    matchCount: (n) => `${n} تطابق`,
    scoreLabel: 'النقاط',
    playAgain: 'العب مجدداً',
    finalTitle: (matches, total) => `تطابقتم في ${matches} من ${total}!`,
    compat: {
      soulmates: 'أنتما توأمان 💑',
      wellMatched: 'أنتما متوافقان جداً 💫',
      beautyInDifference: 'الاختلاف جميل! ✨',
    },
    optionA: 'الخيار أ',
    optionB: 'الخيار ب',
    chooseCategoriesTitle: 'اختر الأجواء',
    chooseCategoriesHint: 'اختر أنواع الأسئلة. اترك الكل فارغاً لمزيج!',
    allCategories: 'مزيج من كل شيء',
    startGame: 'ابدأ اللعبة',
    partner: 'الشريك',
    spectatorWaiting: 'بانتظار بدء اللاعبين…',
    answered: (done, total) => `${done}/${total} أجابوا`,
    orLabel: 'أو',
    pickedTag: 'تم الاختيار',
    hostChoosing: 'المضيف يختار الأجواء…',
    matchesOf: (matched, total) => `${matched} / ${total} تطابق`,
  },
};

export function getWouldYouRatherStrings(locale: GameLocale): WyrStrings {
  return STRINGS[locale];
}
