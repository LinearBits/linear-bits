export type StepGalleryCommand = 'prev' | 'next' | 'start' | 'end';

export function clampStepIndex(index: number, total: number): number {
  if (total <= 0) return 0;
  return Math.min(Math.max(0, index), total - 1);
}

/** Map a key to a gallery browse command, or null when the key is unrelated. */
export function stepGalleryCommandForKey(key: string): StepGalleryCommand | null {
  switch (key) {
    case 'ArrowDown':
    case 'ArrowRight':
    case 'j':
    case 'J':
    case 'PageDown':
      return 'next';
    case 'ArrowUp':
    case 'ArrowLeft':
    case 'k':
    case 'K':
    case 'PageUp':
      return 'prev';
    case 'Home':
      return 'start';
    case 'End':
      return 'end';
    default:
      return null;
  }
}

export function applyStepGalleryCommand(
  index: number,
  total: number,
  command: StepGalleryCommand,
): number {
  switch (command) {
    case 'prev':
      return clampStepIndex(index - 1, total);
    case 'next':
      return clampStepIndex(index + 1, total);
    case 'start':
      return 0;
    case 'end':
      return clampStepIndex(total - 1, total);
  }
}
