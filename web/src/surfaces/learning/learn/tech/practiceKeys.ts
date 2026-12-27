import { isEditableTarget, isInteractiveTarget } from '@/lib/utils/keyboard';

const CONTROL =
  'button, a[href], summary, [role="button"], [role="link"], [role="menuitem"], [role="option"], [role="tab"], [role="slider"]';

/**
 * Whether Space or Enter belongs to the focused control instead of the page.
 * The selected tab or list row keeps focus after a click, and pressing it again
 * does nothing, so the practice shortcut gets the key there.
 */
export function controlOwnsPress(target: EventTarget | null): boolean {
  if (isEditableTarget(target)) return true;
  if (!isInteractiveTarget(target)) return false;
  const control = target.closest(CONTROL);
  return !control?.matches(
    '[role="tab"][aria-selected="true"], [role="option"][aria-selected="true"]',
  );
}
