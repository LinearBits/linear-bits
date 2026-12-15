import type { MouseEvent, PointerEvent, ReactNode } from 'react';
import { glyphFor } from '@/content/problemShape';
import type { Item } from '@/content/types';
import { OrbitButton } from '@/surfaces/learning/learn/orbit/OrbitButton';
import { orbitCopy } from '@/surfaces/learning/learn/orbit/orbitCopy';
import { useOrbitTrigger } from '@/surfaces/learning/learn/orbit/useOrbitTrigger';
import './notebook-problem.css';

function actionControl(action: HTMLElement) {
  return action.querySelector<HTMLButtonElement | HTMLAnchorElement>('button, a[href]');
}

/** The word is part of the hit target, same as the masthead chips. */
function AsideCommentAction({ children }: { children: ReactNode }) {
  const keepDismissInside = (event: PointerEvent<HTMLDivElement>) => {
    const control = actionControl(event.currentTarget);
    if (!control || control.contains(event.target as Node)) return;
    event.stopPropagation();
  };
  const forward = (event: MouseEvent<HTMLDivElement>) => {
    const control = actionControl(event.currentTarget);
    if (!control || control.matches(':disabled')) return;
    if (control.contains(event.target as Node)) return;
    control.click();
  };
  return (
    <div
      className="nb-masthead__title-action nodrag nowheel"
      onPointerDown={keepDismissInside}
      onClick={forward}
    >
      {children}
    </div>
  );
}

/**
 * Comments pinned to the bottom of the problem book's right page. The word
 * beside the button belongs to it: when a guest has no thread to read the
 * button is gone, and so is the strip.
 */
export function NotebookAsideComments({ item }: { item: Item }) {
  const { visible } = useOrbitTrigger('item', item.id);
  if (!visible) return null;
  return (
    <div className="nb-aside-comments nb-masthead__title-actions nodrag nowheel">
      <AsideCommentAction>
        <OrbitButton
          entityType="item"
          entityId={item.id}
          title={item.title}
          nucleusGlyph={() => glyphFor(item)}
          className="problem-book-masthead__orbit shrink-0"
        />
        <span className="nb-masthead__title-action-label" aria-hidden="true">
          {orbitCopy.caption}
        </span>
      </AsideCommentAction>
    </div>
  );
}
