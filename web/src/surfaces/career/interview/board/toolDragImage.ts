/**
 * The chip that follows the pointer while a tool item is dragged onto the
 * board: what is coming and how many cards it makes, instead of a screenshot
 * of the button that started the drag.
 */
export function setToolDragImage(data: DataTransfer, label: string, count = 1): void {
  if (typeof document === 'undefined' || typeof data.setDragImage !== 'function') return;
  const chip = document.createElement('div');
  chip.className = 'idea-tool-drag-chip';
  const text = document.createElement('span');
  text.textContent = label.length > 48 ? `${label.slice(0, 47)}…` : label;
  chip.append(text);
  if (count > 1) {
    const badge = document.createElement('b');
    badge.textContent = String(count);
    chip.append(badge);
  }
  document.body.append(chip);
  data.setDragImage(chip, 16, 16);
  // The browser has its picture once this task ends.
  window.setTimeout(() => chip.remove(), 0);
}
