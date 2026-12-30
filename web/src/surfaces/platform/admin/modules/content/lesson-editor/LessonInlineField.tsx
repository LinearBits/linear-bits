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
    if (lastEmittedRef.current === value) return;
    const html = sanitizeLessonHtml(value);
    if (node.innerHTML !== html) node.innerHTML = html;
  }, [value]);

  const emitCurrent = () => {
    const node = ref.current;
    if (!node) return;
    const html = node.innerHTML;
    lastEmittedRef.current = html;
    onChange(html);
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
