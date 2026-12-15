import type { ReactNode } from 'react';
import { PanelBoundary } from '@linearbits/sdk/ui';
import { useArcadeStrings, useGamesLocale, type GameLocale } from '../locale';

type CrashCopy = Readonly<Record<GameLocale, Readonly<{ title: string; hint: string }>>>;

/**
 * Keeps a crash inside one arcade panel (a canvas, a chart): the panel shows a
 * failure card in the arcade's language with Try again, and the rest of the
 * surface keeps working. Clears itself when a `resetKeys` value changes. Focus
 * moves to Try again only when the crash took the focused control, so a
 * shortcut pressed from the page keeps reaching the page.
 */
export function ArcadePanelBoundary({
  what,
  copy,
  resetKeys,
  children,
}: {
  what: string;
  copy: CrashCopy;
  resetKeys?: readonly unknown[] | undefined;
  children: ReactNode;
}) {
  const { locale } = useGamesLocale();
  const t = useArcadeStrings();
  const { title, hint } = copy[locale];
  return (
    <PanelBoundary
      what={what}
      resetKeys={resetKeys}
      title={title}
      hint={hint}
      retryLabel={t.status.retry}
      fallbackClassName="w-full"
    >
      {children}
    </PanelBoundary>
  );
}
