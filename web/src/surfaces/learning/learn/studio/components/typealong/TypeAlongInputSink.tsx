import { useEffect, useRef, type RefObject } from 'react';

function coarsePointer(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
}

/**
 * A visually hidden textarea inside a typing surface. The surface is a
 * non-editable div, so a phone raises no soft keyboard for it and dead keys
 * (US-Intl `' " ^ ~`, macOS accents) have nowhere to compose. On a touch device
 * the surface hands focus here; on a dead key it does so for the composition.
 * Whatever text lands is handed to `onText` and cleared; keydowns still bubble
 * to the surface's own handler, which claims every key it types.
 */
export function TypeAlongInputSink({
  surfaceRef,
  onText,
}: {
  surfaceRef: RefObject<HTMLDivElement | null>;
  onText: (text: string) => void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const composing = useRef(false);

  useEffect(() => {
    const surface = surfaceRef.current;
    const sink = ref.current;
    if (!surface || !sink) return;
    const onFocus = (e: FocusEvent) => {
      if (e.target === surface && coarsePointer()) sink.focus({ preventScroll: true });
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Dead' && e.target === surface && !e.ctrlKey && !e.metaKey) {
        sink.focus({ preventScroll: true });
      }
    };
    surface.addEventListener('focus', onFocus);
    surface.addEventListener('keydown', onKeyDown);
    return () => {
      surface.removeEventListener('focus', onFocus);
      surface.removeEventListener('keydown', onKeyDown);
    };
  }, [surfaceRef]);

  const flush = () => {
    const sink = ref.current;
    if (!sink || composing.current) return;
    const text = sink.value;
    sink.value = '';
    if (text) onText(text);
    // A desktop keyboard goes back to the surface (its focus ring and label).
    if (document.activeElement === sink && !coarsePointer()) {
      surfaceRef.current?.focus({ preventScroll: true });
    }
  };

  return (
    <textarea
      ref={ref}
      aria-hidden="true"
      tabIndex={-1}
      rows={1}
      inputMode="text"
      autoCapitalize="off"
      autoComplete="off"
      autoCorrect="off"
      spellCheck={false}
      data-testid="tal-input-sink"
      // 16px keeps iOS from zooming the page when the sink takes focus.
      className="sr-only text-[16px]"
      onCompositionStart={() => {
        composing.current = true;
      }}
      onCompositionEnd={() => {
        composing.current = false;
        flush();
      }}
      onInput={flush}
      onPaste={(e) => e.preventDefault()}
      onDrop={(e) => e.preventDefault()}
    />
  );
}
