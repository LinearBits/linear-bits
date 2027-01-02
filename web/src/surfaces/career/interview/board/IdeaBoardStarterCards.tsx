import { useEffect, useRef, type CSSProperties } from 'react';
import { catalogItem, type IdeaCatalogItem } from './ideaNodeCatalog';
import type { BoardModeId } from './boardModeRegistry';

const STARTERS = [
  {
    id: 'idea',
    tag: 'Idea',
    tone: 'sun',
    sample: 'What if we cache the last answer?',
    style: { left: '8%', top: '13%', '--tilt': '-6deg', '--depth': 1, '--delay': '0s' },
  },
  {
    id: 'question',
    tag: 'Question',
    tone: 'sky',
    sample: 'How does this hold up at 10× the traffic?',
    style: { right: '10%', top: '16%', '--tilt': '5deg', '--depth': 0.6, '--delay': '-2s' },
  },
  {
    id: 'code',
    tag: 'Code',
    tone: 'mint',
    sample: 'for (int x : nums)\n  seen.add(x);',
    style: { left: '14%', bottom: '14%', '--tilt': '4deg', '--depth': 0.8, '--delay': '-4s' },
  },
  {
    id: 'sketch',
    tag: 'Sketch',
    tone: 'lavender',
    sample: '',
    style: { right: '25%', bottom: '14%', '--tilt': '-4deg', '--depth': 1.2, '--delay': '-1s' },
  },
] as const;

export function IdeaBoardStarterCards({
  allow,
  onAdd,
}: {
  mode?: BoardModeId;
  allow: (item: IdeaCatalogItem) => boolean;
  onAdd: (item: IdeaCatalogItem) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const layer = ref.current;
    const stage = layer?.parentElement;
    if (!layer || !stage) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    let frame = 0;
    let next = { x: 0, y: 0 };
    const apply = () => {
      frame = 0;
      layer.style.setProperty('--sx', next.x.toFixed(3));
      layer.style.setProperty('--sy', next.y.toFixed(3));
    };
    const onMove = (event: PointerEvent) => {
      const rect = stage.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      next = {
        x: ((event.clientX - rect.left) / rect.width) * 2 - 1,
        y: ((event.clientY - rect.top) / rect.height) * 2 - 1,
      };
      if (!frame) frame = window.requestAnimationFrame(apply);
    };
    const onLeave = () => {
      next = { x: 0, y: 0 };
      if (!frame) frame = window.requestAnimationFrame(apply);
    };
    stage.addEventListener('pointermove', onMove, { passive: true });
    stage.addEventListener('pointerleave', onLeave);
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      stage.removeEventListener('pointermove', onMove);
      stage.removeEventListener('pointerleave', onLeave);
    };
  }, []);

  return (
    <div ref={ref} className="idea-board__starters">
      {STARTERS.map((starter) => {
        const item = catalogItem(starter.id);
        if (!item || !allow(item)) return null;
        const Icon = item.icon;
        return (
          <button
            tabIndex={0}
            key={starter.id}
            type="button"
            className="idea-board__starter"
            data-tone={starter.tone}
            style={starter.style as CSSProperties}
            aria-label={`Add ${item.label.toLowerCase()} card`}
            onPointerDown={(event) => event.stopPropagation()}
            onDoubleClick={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation();
              onAdd(item);
            }}
          >
            <span className="idea-board__starter-card">
              <Icon size={15} aria-hidden className="idea-board__starter-icon" />
              {starter.id === 'sketch' ? (
                <svg viewBox="0 0 120 54" aria-hidden className="idea-board__starter-sketch">
                  <path d="M6 40c14-26 30-30 42-12s26 14 34-6 22-14 32 4" />
                  <circle cx="22" cy="18" r="7" />
                  <path d="M80 44l14-10 12 8" />
                </svg>
              ) : (
                <span
                  className="idea-board__starter-sample"
                  data-code={starter.id === 'code' || undefined}
                >
                  {starter.sample}
                </span>
              )}
            </span>
            <span className="idea-board__starter-tag">+ {starter.tag}</span>
          </button>
        );
      })}
    </div>
  );
}
