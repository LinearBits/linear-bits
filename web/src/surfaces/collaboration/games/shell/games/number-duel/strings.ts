import { countLabel } from '@/lib/utils/plural';
import type { GameLocale } from '../../locale';
import { getGameCommonStrings, type GameCommonStrings } from '../../locale/gameCommon';
import type { HeatLevel } from './logic';

export type NumberDuelStrings = GameCommonStrings & {
  title: string;
  tagline: string;
  roundOf: (round: number, total: number) => string;
  peerGuessing: (name: string) => string;
  youGuessing: string;
  pickSecret: string;
  lockItIn: string;
  keeperThinking: (name: string, min: number, max: number) => string;
  yourSecret: string;
  peerIsGuessing: (name: string, count: number) => string;
  yourGuess: string;
  guessCta: (value: number) => string;
  checking: string;
  proximity: string;
  guessCount: (n: number) => string;
  crackedIt: (count: number) => string;
  peerNeeded: (name: string, count: number) => string;
  swappingRoles: string;
  youWin: string;
  peerWins: (name: string) => string;
  tie: string;
  matchSummary: (mine: number, peer: number, name: string) => string;
  spectatorSecretHidden: string;
  guessFeed: string;
  /** Read to the guesser when the keeper answers, e.g. "42: higher, Hot". */
  guessFeedback: (value: number, direction: string, heat: string) => string;
  heat: Record<HeatLevel, string>;
  /** Badge on whoever is guessing right now. */
  live: string;
  /** Accessible names for the dial's controls and a guess's direction. */
  stepDown: string;
  stepUp: string;
  numberLabel: string;
  higher: string;
  lower: string;
};

const STRINGS: Record<GameLocale, NumberDuelStrings> = {
  ar: {
    ...getGameCommonStrings('ar'),
    title: 'مبارزة الأرقام',
    tagline: 'أخفِ رقماً بين ١ و١٠٠، ثم تسابقا لكشف رقم الخصم بأقل عدد من التخمينات.',
    roundOf: (round, total) => `الجولة ${round} من ${total}`,
    peerGuessing: (name) => `${name} يخمّن`,
    youGuessing: 'أنت تخمّن',
    pickSecret: 'اختر رقماً سرياً',
    lockItIn: 'ثبّت الرقم',
    keeperThinking: (name, min, max) => `${name} يفكّر في رقم بين ${min} و${max}…`,
    yourSecret: 'رقمك السري',
    peerIsGuessing: (name, count) => `${name} يخمّن… ${count} حتى الآن`,
    yourGuess: 'تخمينك',
    guessCta: (value) => `خمّن ${value}`,
    checking: 'جارٍ التحقق…',
    proximity: 'القرب',
    guessCount: (n) => `${n} تخمين`,
    crackedIt: (count) => `كشفته في ${count}! 🎯`,
    peerNeeded: (name, count) => `${name} احتاج ${count} تخمينات`,
    swappingRoles: 'تبديل الأدوار…',
    youWin: '🏆 فزت!',
    peerWins: (name) => `${name} فاز`,
    tie: 'تعادل!',
    matchSummary: (mine, peer, name) => `أنت: ${mine} تخمينات · ${name}: ${peer} تخمينات`,
    spectatorSecretHidden: 'الرقم السري مخفي',
    guessFeed: 'سجل التخمينات',
    guessFeedback: (value, direction, heat) => `${value}: ${direction}، ${heat}`,
    heat: {
      burning: 'ساخن جداً 🔥',
      hot: 'ساخن 🌶️',
      warm: 'دافئ ☀️',
      cold: 'بارد ❄️',
      freezing: 'متجمّد 🧊',
    },
    live: 'مباشر',
    stepDown: 'ناقص واحد',
    stepUp: 'زائد واحد',
    numberLabel: 'الرقم',
    higher: 'أعلى',
    lower: 'أقل',
  },
  en: {
    ...getGameCommonStrings('en'),
    title: 'Number Duel',
    tagline: 'Hide a number 1–100, then race to crack each other’s in the fewest guesses.',
    roundOf: (round, total) => `Round ${round} of ${total}`,
    peerGuessing: (name) => `${name} is guessing`,
    youGuessing: 'You are guessing',
    pickSecret: 'Pick a secret number',
    lockItIn: 'Lock it in',
    keeperThinking: (name, min, max) => `${name} is thinking of a number ${min}–${max}…`,
    yourSecret: 'Your secret',
    peerIsGuessing: (name, count) => `${name} is guessing… ${count} so far`,
    yourGuess: 'Your guess',
    guessCta: (value) => `Guess ${value}`,
    checking: 'Checking…',
    proximity: 'Proximity',
    guessCount: (n) => countLabel(n, 'guess', 'guesses'),
    crackedIt: (count) => `You cracked it in ${count}! 🎯`,
    peerNeeded: (name, count) => `${name} needed ${countLabel(count, 'guess', 'guesses')}`,
    swappingRoles: 'Swapping roles…',
    youWin: '🏆 You win!',
    peerWins: (name) => `${name} wins`,
    tie: 'It’s a tie!',
    matchSummary: (mine, peer, name) =>
      `You: ${countLabel(mine, 'guess', 'guesses')} · ${name}: ${countLabel(peer, 'guess', 'guesses')}`,
    spectatorSecretHidden: 'Secret hidden',
    guessFeed: 'Guess feed',
    guessFeedback: (value, direction, heat) => `${value}: ${direction}, ${heat}`,
    heat: {
      burning: 'Burning 🔥',
      hot: 'Hot 🌶️',
      warm: 'Warm ☀️',
      cold: 'Cold ❄️',
      freezing: 'Freezing 🧊',
    },
    live: 'live',
    stepDown: 'minus one',
    stepUp: 'plus one',
    numberLabel: 'number',
    higher: 'higher',
    lower: 'lower',
  },
};

export function getNumberDuelStrings(locale: GameLocale): NumberDuelStrings {
  return STRINGS[locale];
}
