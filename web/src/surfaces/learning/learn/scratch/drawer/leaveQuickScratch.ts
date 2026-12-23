import { closeOverlay } from '@/lib/navigation/overlayRoute';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { closeQuickScratch } from '@/store/learn/quickScratchStore';

/**
 * Closes Quick Scratch before it leaves for another page, and says whether
 * that page should take the drawer's history entry (`{ replace }`): left
 * behind, it is a copy of the page underneath and Back would seem to do
 * nothing. Safe when the drawer is not open — nothing is closed or replaced.
 */
export function leaveQuickScratch(runtime: AppRuntime): boolean {
  const replace = closeOverlay('scratch');
  closeQuickScratch(runtime);
  return replace;
}
