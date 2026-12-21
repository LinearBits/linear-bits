/**
 * `ExpandingTextArea` — a textarea that grows with its content between
 * `minRows` and `maxRows` (then scrolls), styled like `INPUT_CLS`. It re-measures
 * when `value` changes, on every input (uncontrolled use), and when its own box
 * resizes. With `onSubmit`, Enter submits and Shift+Enter inserts a newline;
 * the Enter that commits an IME composition is left to the IME.
 *
 * Adapted from Supabase packages/ui/src/components/ExpandingTextArea/index.tsx (Apache-2.0).
 */
import {
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  type InputEvent,
  type KeyboardEvent,
  type TextareaHTMLAttributes,
} from 'react';
import { cn } from './cn';
import { INPUT_CLS } from './formControls';
import { isImeComposing } from './imeComposing';

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export interface ExpandingTextAreaProps extends Omit<
  TextareaHTMLAttributes<HTMLTextAreaElement>,
  'onSubmit' | 'value' | 'rows'
> {
  readonly value?: string | undefined;
  /** Rows shown when empty (default 1). */
  readonly minRows?: number | undefined;
  /** Rows before the field scrolls instead of growing. Unbounded when omitted. */
  readonly maxRows?: number | undefined;
  /** Fired on Enter (not Shift+Enter, not during IME composition) with the current text. */
  readonly onSubmit?:
    | ((value: string, event: KeyboardEvent<HTMLTextAreaElement>) => void)
    | undefined;
}

function px(value: string): number {
  const n = Number.parseFloat(value);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Sizes a `box-sizing: border-box` textarea to its content, clamped to
 * [minRows, maxRows] line boxes plus padding and borders.
 */
export function resizeTextArea(el: HTMLTextAreaElement, minRows: number, maxRows?: number): void {
  const view = el.ownerDocument.defaultView;
  if (!view) return;
  const style = view.getComputedStyle(el);
  const fontSize = px(style.fontSize) || 13;
  const lineHeight = px(style.lineHeight) || fontSize * 1.4;
  const borders = px(style.borderTopWidth) + px(style.borderBottomWidth);
  const chrome = px(style.paddingTop) + px(style.paddingBottom) + borders;
  const rowsMin = Math.max(1, minRows);

  el.style.height = 'auto';
  // scrollHeight already includes padding; a border-box height adds borders.
  const content = el.scrollHeight + borders;
  const min = rowsMin * lineHeight + chrome;
  const max =
    maxRows !== undefined && maxRows >= rowsMin
      ? maxRows * lineHeight + chrome
      : Number.POSITIVE_INFINITY;
  const next = Math.min(max, Math.max(min, content));
  el.style.height = `${Math.round(next)}px`;
  el.style.overflowY = content > max ? 'auto' : 'hidden';
}

export const ExpandingTextArea = forwardRef<HTMLTextAreaElement, ExpandingTextAreaProps>(
  function ExpandingTextArea(
    { className, value, minRows = 1, maxRows, onSubmit, onKeyDown, onInput, ...props },
    ref,
  ) {
    const innerRef = useRef<HTMLTextAreaElement | null>(null);
    const fallbackId = useId();

    const setRefs = useCallback(
      (node: HTMLTextAreaElement | null) => {
        innerRef.current = node;
        if (typeof ref === 'function') ref(node);
        else if (ref) ref.current = node;
      },
      [ref],
    );

    const resize = useCallback(() => {
      if (innerRef.current) resizeTextArea(innerRef.current, minRows, maxRows);
    }, [minRows, maxRows]);

    useIsoLayoutEffect(() => {
      resize();
    }, [value, resize]);

    // A measurement taken mid-layout (an ancestor still settling its width)
    // would otherwise stick until the next value change.
    useEffect(() => {
      const el = innerRef.current;
      if (!el || typeof ResizeObserver === 'undefined') return undefined;
      let lastWidth = el.getBoundingClientRect().width;
      const observer = new ResizeObserver(() => {
        const width = el.getBoundingClientRect().width;
        // Only width changes reflow text; our own height writes must not loop.
        if (width !== lastWidth) {
          lastWidth = width;
          resize();
        }
      });
      observer.observe(el);
      return () => observer.disconnect();
    }, [resize]);

    const handleInput = (event: InputEvent<HTMLTextAreaElement>) => {
      onInput?.(event);
      resize();
    };

    const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
      onKeyDown?.(event);
      if (
        event.defaultPrevented ||
        !onSubmit ||
        event.key !== 'Enter' ||
        event.shiftKey ||
        isImeComposing(event)
      ) {
        return;
      }
      event.preventDefault();
      onSubmit(event.currentTarget.value, event);
    };

    return (
      <textarea
        {...props}
        id={props.id ?? fallbackId}
        ref={setRefs}
        rows={Math.max(1, minRows)}
        value={value}
        onInput={handleInput}
        onKeyDown={handleKeyDown}
        data-invalid={
          props['aria-invalid'] && props['aria-invalid'] !== 'false' ? 'true' : undefined
        }
        className={cn(
          INPUT_CLS,
          'shared-expanding-text-area box-border block resize-none leading-relaxed',
          className,
        )}
      />
    );
  },
);
ExpandingTextArea.displayName = 'ExpandingTextArea';
