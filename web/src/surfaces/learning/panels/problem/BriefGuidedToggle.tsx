import { chordHint } from '@/lib/utils/keyboard';
import { EraserIcon, HighlighterIcon, SparklesIcon, Undo2Icon } from 'lucide-react';
import type { Item } from '@/content/types';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { useAuthOptional } from '@/platform/session/authContext';
import { useBriefGuidedMarks, useBriefGuidedMode } from '@/store/user-prefs/briefGuidedPrefs';
import { useCoachHighlights } from '@/store/user-prefs/coachHighlights';

/** Guide enables circling; while on, Undo reverses the last tap and Clear exits. */
export function BriefGuidedToggle({
  itemId,
  item,
  className,
}: {
  itemId: string;
  item?: Item;
  className?: string;
}) {
  const [guided, setGuided] = useBriefGuidedMode();
  const { marks, canUndo, clearMarks, undoLastMark } = useBriefGuidedMarks(itemId);
  const auth = useAuthOptional();
  const accountId =
    auth && !auth.loading && !auth.authUnavailable && !auth.isAnonymous && !auth.impersonating
      ? (auth.profile?.id ?? auth.userId ?? '')
      : '';
  const coach = useCoachHighlights(
    accountId,
    item?.id === itemId ? itemId : '',
    item?.contentVersion ?? '',
  );
  const count = marks.size;
  const countLabel =
    count === 0 ? 'no words circled' : count === 1 ? '1 word circled' : `${count} words circled`;

  return (
    <span className={cn('problem-brief-guided__toggle-group', className)}>
      {guided && canUndo ? (
        <Tooltip label={`Undo last circle (${chordHint('⌘Z')})`}>
          <button
            tabIndex={0}
            type="button"
            className="problem-brief-guided__undo nodrag"
            aria-label="Undo last circle"
            onClick={(e) => {
              e.stopPropagation();
              undoLastMark();
            }}
          >
            <Undo2Icon className="h-3 w-3" aria-hidden />
          </button>
        </Tooltip>
      ) : null}
      <Tooltip
        label={
          guided
            ? `${countLabel} — Clear circled words and leave Guide`
            : 'Enable Guide — circle important words'
        }
      >
        <button
          tabIndex={0}
          type="button"
          className={cn(
            'problem-brief-guided__toggle problem-brief-guided__toggle--icon nodrag',
            guided && 'problem-brief-guided__toggle--on',
          )}
          aria-label={guided ? 'Clear' : 'Guide'}
          aria-pressed={guided}
          aria-description={
            guided
              ? `${countLabel} — clear circled words and leave Guide`
              : 'Circle important words'
          }
          onClick={(e) => {
            e.stopPropagation();
            if (guided) {
              clearMarks();
              setGuided(false);
              return;
            }
            setGuided(true);
          }}
        >
          {guided ? (
            <EraserIcon className="h-3 w-3" aria-hidden />
          ) : (
            <HighlighterIcon className="h-3 w-3" aria-hidden />
          )}
        </button>
      </Tooltip>
      {coach.hasHighlights ? (
        <Tooltip
          label={
            coach.visible ? 'Hide saved AI Coach highlights' : 'Show saved AI Coach highlights'
          }
        >
          <button
            tabIndex={0}
            type="button"
            className={cn(
              'problem-brief-guided__toggle problem-brief-guided__toggle--icon nodrag',
              coach.visible && 'problem-brief-guided__toggle--on',
            )}
            aria-label={coach.visible ? 'Hide Coach highlights' : 'Show Coach highlights'}
            aria-pressed={coach.visible}
            onClick={(event) => {
              event.stopPropagation();
              coach.toggleVisible();
            }}
          >
            <SparklesIcon className="h-3 w-3" aria-hidden />
          </button>
        </Tooltip>
      ) : null}
    </span>
  );
}
