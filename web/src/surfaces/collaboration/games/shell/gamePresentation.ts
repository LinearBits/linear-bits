import type { GameLocale } from './locale';
import type { GameDef } from './types';

const GAME_EMOJI: Record<string, string> = {
  'would-you-rather': '💕',
  'number-duel': '🔢',
  'tic-tac-toe': '⭕',
  'rock-paper-scissors': '✊',
  'mind-meld': '🧠',
  'reaction-duel': '⚡',
  jigsaw: '🧩',
  memory: '🃏',
  slide: '🔀',
  four: '🔴',
};

const GAME_ACCENT: Record<string, string> = {
  'would-you-rather': '#db2777',
  'number-duel': '#4f46e5',
  'tic-tac-toe': '#0ea5e9',
  'rock-paper-scissors': '#f59e0b',
  'mind-meld': '#8b5cf6',
  'reaction-duel': '#10b981',
  jigsaw: '#0ea5e9',
  memory: '#a855f7',
  slide: '#f59e0b',
  four: '#ef4444',
};

const HOW_TO_PLAY: Record<GameLocale, Record<string, string>> = {
  en: {
    'would-you-rather':
      'Pick between two options at the same time. Matching answers score highest, split answers still move the round forward.',
    'number-duel':
      'Hide a secret number from 1 to 100, then race to crack the other player’s number in the fewest guesses.',
    'tic-tac-toe':
      'Classic 3×3 tactics with a live turn clock. Build three in a row before the board fills.',
    'rock-paper-scissors':
      'Lock your throw, reveal together, and win the best-of-five race. Send quick taunts during reveal beats.',
    'mind-meld':
      'Answer this-or-that prompts together and chase a higher sync score across the full set.',
    'reaction-duel':
      'Hold steady until green, then tap first. Jumping early becomes a false start penalty.',
    jigsaw:
      'Drag the scattered pieces back into the frame. In a room you both move pieces on the same board.',
    memory:
      'Flip two cards per turn and keep what matches. Most pairs wins — alone or head to head.',
    slide:
      'Slide tiles into the empty slot until the photo is whole again. Fewest moves bragging rights.',
    four: 'Take turns dropping discs. First to line up four in any direction takes the round.',
  },
  ar: {
    'would-you-rather':
      'اختر بين خيارين في نفس اللحظة. الإجابات المتطابقة تسجل أعلى نتيجة، والاختلاف لا يوقف الجولة.',
    'number-duel':
      'اخف رقماً من 1 إلى 100، ثم سابق لاكتشاف رقم اللاعب الآخر بأقل عدد من التخمينات.',
    'tic-tac-toe':
      'تكتيك 3×3 كلاسيكي مع مؤقت حي لكل دور. اصنع ثلاثة على خط واحد قبل امتلاء اللوحة.',
    'rock-paper-scissors':
      'ثبّت رميتك ثم اكشفوا معاً في سباق أفضل من خمس. أرسل استفزازات سريعة أثناء لحظات الكشف.',
    'mind-meld': 'أجيبوا على أسئلة هذا أو ذاك معاً، وحاولوا رفع نسبة الانسجام عبر المجموعة كاملة.',
    'reaction-duel': 'انتظر حتى يظهر الأخضر، ثم اضغط أولاً. الضغط المبكر يتحول إلى عقوبة بدء خاطئ.',
    jigsaw: 'اسحب القطع المتناثرة إلى الإطار. في الغرفة تحركان القطع معاً على نفس اللوحة.',
    memory:
      'اقلب بطاقتين في كل دور واحتفظ بما يتطابق. من يجمع أزواجاً أكثر يفوز — وحدك أو ضد صديق.',
    slide: 'حرّك البلاطات نحو الفراغ حتى تكتمل الصورة من جديد. الأقل حركاتٍ هو الأمهر.',
    four: 'تبادلا إسقاط الأقراص. أول من يصفّ أربعة في أي اتجاه يفوز بالجولة.',
  },
};

export function gameAccentColor(game: GameDef | string): string {
  if (typeof game === 'object' && game.accent) return game.accent;
  if (typeof game === 'string') return GAME_ACCENT[game] ?? 'var(--accent)';
  return 'var(--accent)';
}

export function gameEmoji(gameId: string): string {
  return GAME_EMOJI[gameId] ?? '🎮';
}

export function gameHowToPlay(gameId: string, locale: GameLocale, fallback: string): string {
  return HOW_TO_PLAY[locale][gameId] ?? fallback;
}
