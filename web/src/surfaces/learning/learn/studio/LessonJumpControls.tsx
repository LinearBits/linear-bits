import { useState, type RefObject } from 'react';
import { ArrowUpIcon, Code2Icon } from 'lucide-react';
import type { LessonOutlineEntry } from './LessonGuideAside';

function reveal(target: HTMLElement) {
  target.tabIndex = -1;
  target.focus({ preventScroll: true });
  target.scrollIntoView?.({ block: 'start', inline: 'nearest' });
}

export function LessonJumpControls({
  pages,
  outline,
  codeCount,
}: {
  pages: RefObject<HTMLDivElement | null>;
  outline: LessonOutlineEntry[];
  codeCount: number;
}) {
  const [labIndex, setLabIndex] = useState(0);
  if (!outline.length && !codeCount) return null;

  const jumpToLab = () => {
    const labs = pages.current?.querySelectorAll<HTMLElement>('.lesson-block--code');
    if (!labs?.length) return;
    const target = labs[labIndex % labs.length];
    if (!target) return;
    reveal(target);
    setLabIndex((labIndex + 1) % labs.length);
  };

  const goToStart = () => {
    const root = pages.current;
    if (!root) return;
    root.scrollTop = 0;
    for (const scroller of root.querySelectorAll<HTMLElement>(
      '.lesson-surface__scroll, .lesson-page',
    )) {
      scroller.scrollTop = 0;
    }
    const heading = root.querySelector<HTMLElement>('h1');
    if (heading) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
    setLabIndex(0);
  };

  return (
    <div className="lesson-jump" role="group" aria-label="Lesson shortcuts">
      {outline.length > 0 && (
        <select
          id="lesson-jump-section"
          name="section"
          aria-label="Jump to section"
          value=""
          onChange={(event) => {
            const target = pages.current?.querySelector<HTMLElement>(
              `#${CSS.escape(event.target.value)}`,
            );
            if (target) reveal(target);
          }}
        >
          <option value="" disabled>
            Jump to section
          </option>
          {outline.map((entry) => (
            <option key={entry.id} value={entry.id}>
              {entry.text}
            </option>
          ))}
        </select>
      )}
      {codeCount > 0 && (
        <button type="button" tabIndex={0} onClick={jumpToLab}>
          <Code2Icon aria-hidden size={15} />
          {codeCount === 1 ? 'Code lab' : `Code lab ${labIndex + 1} of ${codeCount}`}
        </button>
      )}
      <button type="button" tabIndex={0} onClick={goToStart}>
        <ArrowUpIcon aria-hidden size={15} />
        Top
      </button>
    </div>
  );
}
