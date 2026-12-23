import { useMemo } from 'react';
import { AwardIcon } from 'lucide-react';
import { useLiveCatalog } from '@/content/catalogStore';
import { useLearningStateResolver } from '@/store/study';
import { cn } from '@/lib/utils/cn';

import { useCanvasActions, Meter, nodeText, nodeTextWrap } from '@/surfaces/collaboration/canvas';

/** #60 Badges: award a badge per course when all its problems are mastered. */
export function BadgesPanelBody() {
  const learningStateFor = useLearningStateResolver();
  const { focusPanel } = useCanvasActions();
  // Live snapshot, not the store proxy: the proxy's identity never changes, so
  // a memo over it would keep boot-catalog results after the API catalog lands.
  const catalog = useLiveCatalog();
  const courses = useMemo(
    () =>
      catalog.courses.map((c) => {
        const items = c.topics.flatMap((t) => t.items).filter((item) => item.pluginId);
        // Counts COMPLETED items while every label on this panel says
        // "mastery". Mastery additionally needs a graduated review card, so the
        // two are different sets — name what is counted.
        const completed = items.filter((item) => learningStateFor(item).completed).length;
        return {
          id: c.id,
          title: c.title,
          total: items.length,
          completed,
          done: items.length > 0 && completed === items.length,
        };
      }),
    [catalog, learningStateFor],
  );
  const earned = courses.filter((c) => c.done).length;
  return (
    <section
      className="practice-panel practice-panel--badges nodrag badges-panel flex min-h-0 flex-1 flex-col gap-2 overflow-hidden"
      onPointerDown={() => focusPanel('mastery')}
    >
      <div className="flex shrink-0 items-center justify-between gap-2 px-0.5">
        <span className={cn('text-ink3', nodeText.xs)}>Topic progress</span>
        <span className={cn('font-mono tabular-nums text-ink2', nodeText.xs)}>
          {earned}/{courses.length}
        </span>
      </div>
      <div className="badges-list nowheel min-h-0 flex-1 overflow-y-auto">
        {courses.map((c) => (
          <article key={c.id} className={cn('badge-course-card', c.done && 'is-complete')}>
            <div className="badge-course-card__icon">
              <AwardIcon className="h-4 w-4" />
            </div>
            <div className="badge-course-card__body">
              <div className={cn('badge-course-card__title text-ink', nodeTextWrap)}>{c.title}</div>
              <Meter
                value={c.completed}
                max={c.total || 1}
                tone={c.done ? 'accent' : 'good'}
                height={5}
              />
            </div>
            <div className="badge-course-card__count">
              {c.completed}/{c.total}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
