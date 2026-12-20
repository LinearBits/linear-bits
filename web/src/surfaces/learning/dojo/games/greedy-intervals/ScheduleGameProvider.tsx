import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { useLevelScopedState } from '@/surfaces/learning/dojo/ui/useLevelScopedState';
import { countLabel } from '@/lib/utils/plural';
import { useDojoGameKeys } from '@/surfaces/learning/dojo/ui/useDojoGameKeys';
import { useDojoGameShell } from '@/surfaces/learning/dojo/ui/useDojoGameShell';
import {
  createDojoGameContext,
  type DojoGameContextValue,
} from '@/surfaces/learning/dojo/ui/dojoGameContext';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { playDojoTone } from '@/store/dojo/dojoAudio';
import {
  LEVELS,
  bookValidity,
  earliestEndCandidates,
  formatTime,
  type ScheduleLevel,
} from './engine/schedule';

export const SCHEDULE_GAME_ID = 'greedy-intervals';

export type ScheduleGameContextValue = DojoGameContextValue<
  ScheduleLevel,
  {
    booked: number[];
    hintIndices: number[];
    hints: boolean;
  }
>;

const ScheduleGame = createDojoGameContext<ScheduleGameContextValue>(
  'useScheduleGame',
  'ScheduleGameProvider',
);

export const useScheduleGame = ScheduleGame.useGame;
export const useScheduleBoard = ScheduleGame.useBoard;

export function ScheduleGameProvider({
  children,
  gameId = SCHEDULE_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<ScheduleLevel> & { children: ReactNode }) {
  const shell = useDojoGameShell({ gameId, levels: levelList });
  const {
    levelId,
    level,
    actions,
    setActions,
    setMessage,
    setError,
    complete,
    failAction,
    finishLevel,
    resetShell,
  } = shell;

  // Level-scoped: a passive-effect reset left one render pairing the new
  // level with the old level's indices, and the board dereferences them.
  const [booked, setBooked] = useLevelScopedState<number[]>(levelId, () => []);
  const [hints, setHints] = useState(false);

  const resetLevel = useCallback(() => {
    resetShell();
    setBooked([]);
  }, [resetShell, setBooked]);

  const bookMeeting = useCallback(
    (index: number) => {
      const meetings = level.meetings;
      const meeting = meetings[index];
      if (!meeting) return;
      const result = bookValidity(level, booked, index);
      if (!result.ok) {
        if (result.reason === 'alreadyBooked') {
          failAction(
            `${meeting.name} is already on your calendar — pick something that still fits.`,
          );
        } else if (result.reason === 'overlap') {
          const conflict = meetings[result.conflictIndex]!;
          failAction(
            `${meeting.name} (${formatTime(meeting.start)}–${formatTime(meeting.end)}) overlaps your ${formatTime(conflict.start)}–${formatTime(conflict.end)} booking (${conflict.name}).`,
          );
        } else {
          const better = meetings[result.betterIndex]!;
          failAction(
            `${meeting.name} ends ${formatTime(meeting.end)}; ${better.name} ends ${formatTime(better.end)} — finishing earlier leaves room for everything ${meeting.name} allows, and more.`,
          );
        }
        return;
      }
      const spent = actions + 1;
      setActions(spent);
      setBooked(result.booked);
      setError(false);
      playDojoTone(spent - 1);
      if (result.done) {
        finishLevel(
          spent,
          `${countLabel(result.booked.length, 'meeting')} booked and nothing compatible remains — that is the true maximum. You matched the optimum!`,
        );
      } else {
        setMessage(
          `Booked ${meeting.name} — it ends ${formatTime(meeting.end)}, the earliest finish among everything that fits.`,
        );
      }
    },
    [actions, booked, failAction, finishLevel, level, setActions, setError, setMessage, setBooked],
  );

  const handleKey = useDojoGameKeys(shell, resetLevel, (key) => {
    if (key >= '1' && key <= '9' && Number(key) <= level.meetings.length) {
      bookMeeting(Number(key) - 1);
    } else {
      switch (key) {
        case '?':
          setHints((h) => !h);
          break;
        default:
          return false;
      }
    }
    return true;
  });

  const hintIndices = useMemo(
    () => (hints && !complete ? earliestEndCandidates(level, booked) : []),
    [booked, complete, hints, level],
  );

  return (
    <ScheduleGame.Provider
      value={{
        ...shell,
        booked,
        hintIndices,
        hints,
        resetLevel,
        handleKey,
      }}
    >
      {children}
    </ScheduleGame.Provider>
  );
}
