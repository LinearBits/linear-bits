import type { DojoStep } from '@/surfaces/learning/dojo/ui/DojoStage';

export function designLabKeys(choiceCount: number): DojoStep[] {
  return [
    ...Array.from({ length: Math.min(choiceCount, 9) }, (_, index): DojoStep => [
      String(index + 1),
      `choose move ${index + 1}`,
    ]),
    ['esc', 'restart the level'],
  ];
}

export function designLabChoiceIndex(key: string, choiceCount: number): number | null {
  if (!/^[1-9]$/.test(key)) return null;
  const index = Number(key) - 1;
  return index < choiceCount ? index : null;
}
