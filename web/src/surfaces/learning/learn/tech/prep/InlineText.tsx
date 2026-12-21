import { Fragment } from 'react';

const INLINE = /(`[^`]+`|\*\*[^*]+\*\*)/;

/** Encyclopedia prose: `code` and **bold**, and nothing else. */
export function InlineText({ text }: { text: string }) {
  return text.split(INLINE).map((part, index) => {
    if (index % 2 === 0) return <Fragment key={index}>{part}</Fragment>;
    return part.startsWith('`') ? (
      <code key={index} className="topic-inline-code">
        {part.slice(1, -1)}
      </code>
    ) : (
      <strong key={index}>{part.slice(2, -2)}</strong>
    );
  });
}
