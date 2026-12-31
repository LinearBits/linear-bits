import { useEffect, useRef } from 'react';
import { sanitizeLessonHtml } from '@linearbits/shared/lessons/media';

/**
 * Editable inline rich-text field (bold / italic / code / highlight / link)
 * used inside structured lesson block views without fighting caret placement.
 */
export function LessonInlineField({
  value,
  placeholder,
  ariaLabel,
  onChange,
  className = 'le-editable',
}: {
  value: string;
  placeholder: string;
  ariaLabel: string;
  onChange: (nextHtml: string) => void;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const lastEmittedRef = useRef<string | null>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const html = sanitizeLessonHtml(value);
    if (lastEmittedRef.current === value && value === html) return;
    if (node.innerHTML !== html) node.innerHTML = html;
  }, [value]);

  const emitCurrent = () => {
    const node = ref.current;
    if (!node) return;
    const raw = node.innerHTML;
    const cleaned = sanitizeLessonHtml(raw);
    const next =
      cleaned === raw.trim()
        ? raw
        : `${/^\s*/.exec(raw)?.[0] ?? ''}${cleaned}${/\s*$/.exec(raw)?.[0] ?? ''}`;
    if (next !== raw) node.innerHTML = next;
    lastEmittedRef.current = next;
    onChange(next);
  };

  return (
    <div
      ref={ref}
      role="textbox"
      aria-label={ariaLabel}
      aria-multiline="true"
      contentEditable
      suppressContentEditableWarning
      className={className}
      data-placeholder={placeholder}
      onInput={emitCurrent}
      onPaste={(event) => {
        const html = event.clipboardData?.getData('text/html');
        if (!html) return;
        event.preventDefault();
        document.execCommand('insertHTML', false, sanitizeLessonHtml(html));
      }}
      onBlur={() => {
        const node = ref.current;
        if (!node) return;
        const cleaned = sanitizeLessonHtml(node.innerHTML);
        if (cleaned !== node.innerHTML) node.innerHTML = cleaned;
        lastEmittedRef.current = cleaned;
        onChange(cleaned);
      }}
    />
  );
}
