import { useCallback } from 'react';
import { useWorkspaceAppearance } from '@/store/workspace';

/**
 * Light/dark for the console, delegated to the app's appearance store.
 *
 * The standalone console owned the `dark` class on `<html>` and its own
 * `admin-theme` storage key. Inside the app that store already drives the same
 * class from an effect, so a second owner would set the class and be reverted
 * on the store's next render — the toggle would visibly bounce back. Sharing
 * the store also means an operator's theme follows them between the console and
 * the rest of the app, which is what one product should do.
 */
export function useTheme(): { dark: boolean; toggle: () => void } {
  const { theme, setTheme } = useWorkspaceAppearance();
  const dark = theme === 'dark';
  const toggle = useCallback(() => setTheme(dark ? 'light' : 'dark'), [dark, setTheme]);
  return { dark, toggle };
}
