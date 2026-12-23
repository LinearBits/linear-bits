/**
 * ta-code-menus — the Sections and Concepts guides as on-demand popovers, opened
 * from dropdown buttons anchored to the code area's bottom-right corner. Keeps the
 * canvas focused on the code while the section map and concept brief stay one
 * click away. Closes on outside click or Escape. (Echoes now live inline in the
 * guide column beside the code — see TypeAlongSessionCanvas.)
 */
import { useCallback, useRef, useState } from 'react';
import { ChevronDownIcon, ListTreeIcon, LockIcon, RadarIcon, WorkflowIcon } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { useDismissOnOutside } from '../../hooks/useDismissOnOutside';
import { TypeAlongSectionMap } from './TypeAlongSectionMap';
import { TypeAlongConcepts } from './TypeAlongConcepts';
import { TypeAlongPatternsBrowser } from './TypeAlongPatternsBrowser';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { scrollToSection } from './typeAlongScroll';
import { useProCodeInsights } from '@/surfaces/learning/learn/premium/useProCodeInsights';

type MenuId = 'sections' | 'concepts' | 'library';

export function TypeAlongCodeMenus({ sessionId }: { sessionId: string }) {
  const runtime = useAppRuntime();
  const codeInsights = useProCodeInsights();
  const [open, setOpen] = useState<MenuId | null>(null);
  const activeOpen = codeInsights.allowed ? open : null;
  const rootRef = useRef<HTMLDivElement>(null);

  const close = useCallback(() => setOpen(null), []);
  // Clicking a section band (note / radar / block) retargets Echoes — never
  // a dismiss of an open menu.
  useDismissOnOutside(open !== null, rootRef, close, { ignoreSelector: '.tal-sec' });

  const toggle = (id: MenuId) => {
    if (!codeInsights.allowed) {
      codeInsights.requestAccess();
      return;
    }
    setOpen((cur) => (cur === id ? null : id));
  };

  return (
    <div className="tal-codemenus nodrag nowheel" ref={rootRef}>
      {activeOpen === 'sections' && (
        <div className="tal-codemenus__pop" role="dialog" aria-modal="false" aria-label="Sections">
          <TypeAlongSectionMap
            sessionId={sessionId}
            onJump={(si) => {
              scrollToSection(runtime, sessionId, si);
              setOpen(null);
            }}
          />
        </div>
      )}
      {activeOpen === 'concepts' && (
        <div className="tal-codemenus__pop" role="dialog" aria-modal="false" aria-label="Concepts">
          <TypeAlongConcepts sessionId={sessionId} />
        </div>
      )}
      {activeOpen === 'library' && (
        <div
          className="tal-codemenus__pop tal-codemenus__pop--wide"
          role="dialog"
          aria-modal="false"
          aria-label="Pattern library"
        >
          <TypeAlongPatternsBrowser />
        </div>
      )}

      <div className="tal-codemenus__bar">
        <Tooltip
          label={
            codeInsights.allowed
              ? 'Section map'
              : `Section map is a ${codeInsights.planName} feature`
          }
        >
          <button
            tabIndex={0}
            type="button"
            className={cn(
              'tal-codemenus__btn',
              activeOpen === 'sections' && 'tal-codemenus__btn--on',
            )}
            aria-expanded={activeOpen === 'sections'}
            onClick={() => toggle('sections')}
            aria-label={
              codeInsights.allowed ? 'Sections' : `Sections with ${codeInsights.planName}`
            }
          >
            <ListTreeIcon className="h-3.5 w-3.5" />
            <span>Sections</span>
            {!codeInsights.allowed ? <LockIcon className="h-3 w-3" aria-hidden /> : null}
            <ChevronDownIcon className="tal-codemenus__caret h-3 w-3" aria-hidden />
          </button>
        </Tooltip>
        <Tooltip
          label={
            codeInsights.allowed
              ? 'Concept brief'
              : `Concept brief is a ${codeInsights.planName} feature`
          }
        >
          <button
            tabIndex={0}
            type="button"
            className={cn(
              'tal-codemenus__btn',
              activeOpen === 'concepts' && 'tal-codemenus__btn--on',
            )}
            aria-expanded={activeOpen === 'concepts'}
            onClick={() => toggle('concepts')}
            aria-label={
              codeInsights.allowed ? 'Concepts' : `Concepts with ${codeInsights.planName}`
            }
          >
            <WorkflowIcon className="h-3.5 w-3.5" />
            <span>Concepts</span>
            {!codeInsights.allowed ? <LockIcon className="h-3 w-3" aria-hidden /> : null}
            <ChevronDownIcon className="tal-codemenus__caret h-3 w-3" aria-hidden />
          </button>
        </Tooltip>
        <Tooltip
          label={
            codeInsights.allowed
              ? 'Pattern library — every recurring block across all problems'
              : `Pattern library is a ${codeInsights.planName} feature`
          }
        >
          <button
            tabIndex={0}
            type="button"
            className={cn(
              'tal-codemenus__btn',
              activeOpen === 'library' && 'tal-codemenus__btn--on',
            )}
            aria-expanded={activeOpen === 'library'}
            onClick={() => toggle('library')}
            aria-label={
              codeInsights.allowed
                ? 'Pattern library'
                : `Pattern library with ${codeInsights.planName}`
            }
          >
            <RadarIcon className="h-3.5 w-3.5" />
            <span>Library</span>
            {!codeInsights.allowed ? <LockIcon className="h-3 w-3" aria-hidden /> : null}
            <ChevronDownIcon className="tal-codemenus__caret h-3 w-3" aria-hidden />
          </button>
        </Tooltip>
      </div>
    </div>
  );
}
