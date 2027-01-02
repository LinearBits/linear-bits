import { useSyncExternalStore } from 'react';
import { safeLocal } from '@linearbits/shared/safeStorage';

const themeKeys = {
  jobs: 'linear-jobs:theme-appearance',
  erp: 'linear-erp:theme-appearance',
  learn: 'linear-pad:theme',
} as const;

function watchTheme(notify: () => void) {
  const observer = new MutationObserver(notify);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  return () => observer.disconnect();
}

function currentTheme() {
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
}

export function useProductTheme() {
  return useSyncExternalStore(watchTheme, currentTheme, () => 'dark' as const);
}

export function toggleProductTheme(product: keyof typeof themeKeys) {
  document.documentElement.classList.toggle('dark');
  safeLocal.setItem(themeKeys[product], currentTheme());
}
