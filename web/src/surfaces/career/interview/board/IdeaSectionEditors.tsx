import { Fragment, useEffect, useRef, useState } from 'react';
import { descriptionTokens } from './ideaSectionActions';

/** Description text with `**bold**` and `` `code` `` runs, as React nodes (no HTML). */
export function DescriptionText({ text }: { text: string }) {
  return (
    <>
      {descriptionTokens(text).map((token, index) => {
        const key = `${index}-${token.type}`;
        if (token.type === 'bold') return <strong key={key}>{token.text}</strong>;
        if (token.type === 'code') return <code key={key}>{token.text}</code>;
        return <Fragment key={key}>{token.text}</Fragment>;
      })}
    </>
  );
}

function useFinishOnce<T>(onDone: (value: T | null, refocus: boolean) => void) {
  const done = useRef(false);
  return (value: T | null, refocus: boolean) => {
    if (done.current) return;
    done.current = true;
    onDone(value, refocus);
  };
}

export function SectionTagEditor({
  initial,
  onDone,
}: {
  initial: string;
  onDone: (value: string | null, refocus: boolean) => void;
}) {
  const [value, setValue] = useState(initial);
  const ref = useRef<HTMLInputElement>(null);
  const finish = useFinishOnce(onDone);
  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);
  return (
    <input
      ref={ref}
      className="idea-section__tag idea-section__tag-input nodrag"
      value={value}
      maxLength={32}
      aria-label="Phase tag"
      placeholder="Phase tag"
      spellCheck={false}
      size={Math.max(8, value.length + 1)}
      onChange={(event) => setValue(event.target.value)}
      onBlur={() => finish(value, false)}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        finish(value, true);
      }}
    />
  );
}

export function SectionTitleEditor({
  initial,
  onDone,
}: {
  initial: string;
  onDone: (value: string | null, refocus: boolean) => void;
}) {
  const [value, setValue] = useState(initial);
  const ref = useRef<HTMLInputElement>(null);
  const finish = useFinishOnce(onDone);
  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);
  return (
    <input
      ref={ref}
      className="idea-section__title-input"
      value={value}
      maxLength={100}
      aria-label="Section title"
      placeholder="Section title"
      onChange={(event) => setValue(event.target.value)}
      onBlur={() => finish(value, false)}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        finish(value, true);
      }}
    />
  );
}

export function SectionDescriptionEditor({
  initial,
  onDone,
}: {
  initial: string;
  onDone: (value: string | null, refocus: boolean) => void;
}) {
  const [value, setValue] = useState(initial);
  const ref = useRef<HTMLTextAreaElement>(null);
  const finish = useFinishOnce(onDone);
  useEffect(() => {
    const area = ref.current;
    if (!area) return;
    area.focus();
    area.setSelectionRange(area.value.length, area.value.length);
  }, []);
  return (
    <textarea
      ref={ref}
      className="idea-section__desc-input nodrag"
      value={value}
      maxLength={600}
      rows={3}
      aria-label="Section description"
      placeholder="What happens here? **bold** and `code` work"
      onChange={(event) => setValue(event.target.value)}
      onBlur={() => finish(value, false)}
      onKeyDown={(event) => {
        const save =
          event.key === 'Escape' || (event.key === 'Enter' && (event.metaKey || event.ctrlKey));
        if (!save) return;
        event.preventDefault();
        event.stopPropagation();
        finish(value, true);
      }}
    />
  );
}
