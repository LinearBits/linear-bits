/** Badges awarded at the end of a Type-along run. Pure, so it can be unit-tested. */

export interface AchievementInput {
  mistakes: number;
  /** Accuracy percentage, 0–100. */
  accuracy: number;
  /** Net words-per-minute. */
  wpm: number;
  maxCombo: number;
  /** Characters auto-filled via the `(` jump. */
  jumped: number;
  /** Times the learner hit Reset during the run. */
  resets: number;
  lines: number;
  /** A new personal best (any dimension) was set. */
  newRecord: boolean;
}

export interface Achievement {
  id: string;
  label: string;
  hint: string;
}

export function computeAchievements(a: AchievementInput): Achievement[] {
  const out: Achievement[] = [];
  if (a.newRecord) out.push({ id: 'record', label: 'New Record', hint: 'Beat your personal best' });
  if (a.mistakes === 0) out.push({ id: 'flawless', label: 'Flawless', hint: 'Zero mistakes' });
  else if (a.accuracy >= 95)
    out.push({ id: 'sharp', label: 'Sharpshooter', hint: '95%+ accuracy' });
  if (a.wpm >= 80) out.push({ id: 'blaze', label: 'Blaze', hint: '80+ WPM' });
  else if (a.wpm >= 50) out.push({ id: 'speed', label: 'Speedster', hint: '50+ WPM' });
  if (a.maxCombo >= 30) out.push({ id: 'combo', label: 'Combo Master', hint: '30+ streak' });
  if (a.resets === 0) out.push({ id: 'oneshot', label: 'One-Shot', hint: 'No resets' });
  if (a.jumped > 0) out.push({ id: 'jumper', label: 'Jumper', hint: 'Skipped a name with (' });
  if (a.lines >= 20) out.push({ id: 'marathon', label: 'Marathoner', hint: '20+ lines' });
  return out;
}
