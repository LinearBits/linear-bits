import { useEffect, useRef } from 'react';
import { isEditableTarget } from '@/lib/utils/keyboard';

export function useTechReaderNavigation({
  selectedId,
  compactReader,
  studyPackOpen,
  revealIndex,
}: {
  selectedId: string | null | undefined;
  compactReader: boolean;
  studyPackOpen: boolean;
  revealIndex: () => void;
}) {
  const readerScrollRef = useRef<HTMLDivElement>(null);
  const navigationFocus = useRef<'reader' | 'index' | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    readerScrollRef.current?.scrollTo?.({ top: 0 });
  }, [selectedId]);

  useEffect(() => {
    const pending = navigationFocus.current;
    if (!pending) return;
    navigationFocus.current = null;
    const index = searchRef.current?.closest('aside');
    const indexVisible = index && getComputedStyle(index).display !== 'none';
    if (pending === 'index' && indexVisible) {
      searchRef.current?.focus();
    } else if (!indexVisible || !index?.contains(document.activeElement)) {
      readerScrollRef.current?.focus({ preventScroll: true });
    }
  }, [selectedId, compactReader]);

  useEffect(() => {
    let focusFrame: number | undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || studyPackOpen) return;
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
      if (
        isEditableTarget(event.target) ||
        (event.target instanceof Element &&
          event.target.closest('dialog, [role="dialog"], [role="combobox"]'))
      )
        return;
      event.preventDefault();
      revealIndex();
      if (focusFrame !== undefined) cancelAnimationFrame(focusFrame);
      focusFrame = requestAnimationFrame(() => {
        searchRef.current?.focus();
        searchRef.current?.select();
      });
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (focusFrame !== undefined) cancelAnimationFrame(focusFrame);
    };
  }, [revealIndex, studyPackOpen]);

  return { readerScrollRef, searchRef, navigationFocus };
}
