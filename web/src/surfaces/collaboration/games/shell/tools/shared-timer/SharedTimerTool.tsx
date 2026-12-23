/**
 * Shared countdown timer for a tools room.
 * Host publishes `RoomState.timerEndsAt` (wall-clock ms); every client derives
 * remaining time locally so the ring stays in sync without a per-tick broadcast.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { PauseIcon, PlayIcon, RotateCcwIcon, TimerIcon } from 'lucide-react';
import { PageToolbar } from '@linearbits/sdk/ui';
import { usePageKeys } from '@linearbits/sdk/ui';
import { useArcadeStrings, useGamesLocale } from '../../locale';
import { useGameRoom } from '../../net/useGameRoom';
import type { RoomState } from '../../room/roomState';
import { formatClock } from '../../ui/clock';
import { CountdownRing } from '../../ui/effects';
import { TouchButton } from '../../ui/gamesUi';
import { usePrefersReducedMotion } from '../../ui/hooks';

const PRESETS = [60, 180, 300, 600] as const;

export function SharedTimerTool() {
  const { locale } = useGamesLocale();
  const t = useArcadeStrings();
  const { sharedState, publishState, role } = useGameRoom();
  const isHost = role === 'host';
  const reduced = usePrefersReducedMotion();
  const [now, setNow] = useState(() => Date.now());

  const ss = useMemo(() => (sharedState as RoomState | null) ?? {}, [sharedState]);
  const endsAt = typeof ss.timerEndsAt === 'number' ? ss.timerEndsAt : null;
  const durationSec =
    typeof ss.timerDurationSec === 'number' && ss.timerDurationSec > 0 ? ss.timerDurationSec : 60;

  useEffect(() => {
    if (isHost && ss.tool !== 'shared-timer') {
      publishState({ ...ss, tool: 'shared-timer', locale });
    }
  }, [isHost, ss, publishState, locale]);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), reduced ? 1000 : 250);
    return () => window.clearInterval(id);
  }, [reduced]);

  const start = useCallback(
    (seconds: number) => {
      if (!isHost) return;
      const base = { ...(sharedState as object | null) };
      publishState({
        ...base,
        tool: 'shared-timer',
        locale,
        timerEndsAt: Date.now() + seconds * 1000,
        timerDurationSec: seconds,
      });
    },
    [isHost, publishState, sharedState, locale],
  );

  const clear = useCallback(() => {
    if (!isHost) return;
    const base = { ...(sharedState as object | null) };
    publishState({
      ...base,
      tool: 'shared-timer',
      locale,
      timerEndsAt: null,
      timerDurationSec: durationSec,
    });
  }, [isHost, publishState, sharedState, locale, durationSec]);

  const remainingMs = endsAt != null ? Math.max(0, endsAt - now) : 0;
  const remaining = endsAt != null ? Math.ceil(remainingMs / 1000) : durationSec;
  const running = endsAt != null && remainingMs > 0;
  const progress = endsAt != null ? remainingMs / (durationSec * 1000) : 1;
  const tone = remaining <= 5 ? 'bad' : remaining <= 15 ? 'accent' : 'good';

  const timeUp = endsAt != null && remainingMs <= 0;

  const toggleTimer = () => (running ? clear() : start(durationSec));
  usePageKeys({ t: { run: toggleTimer, label: t.timer.shortcut }, T: toggleTimer }, isHost);

  return (
    <div className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center gap-[var(--erp-section-gap,1.5rem)] p-[var(--hpad,1.5rem)]">
      <div className="flex flex-col items-center gap-2 text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-warn/30 bg-warnbg px-3 py-1 text-xs font-black uppercase tracking-wide text-warn">
          <TimerIcon aria-hidden="true" className="h-3.5 w-3.5" />
          {t.tools.timerName}
        </span>
        <h2 className="text-2xl font-black tracking-tight text-ink">{t.tools.timerTagline}</h2>
        <p className="max-w-sm text-sm font-medium text-ink2">{t.tools.timerDesc}</p>
      </div>

      <div className="flex flex-col items-center gap-3">
        {running ? (
          <CountdownRing
            progress={progress}
            size={120}
            tone={tone}
            label={formatClock(remaining)}
            labelClassName="text-3xl"
          />
        ) : (
          <div className="grid h-[120px] w-[120px] place-items-center rounded-full border-4 border-dashed border-edge2 text-3xl font-black tabular-nums text-ink">
            {formatClock(timeUp ? 0 : durationSec)}
          </div>
        )}
        <p role="status" className="min-h-5 text-sm font-black text-bad">
          {timeUp ? t.timer.timeUp : null}
        </p>
      </div>

      {isHost ? (
        <PageToolbar label={t.tools.timerName} className="w-full flex-col">
          <div className="flex flex-wrap justify-center gap-2">
            {PRESETS.map((sec) => (
              <TouchButton
                key={sec}
                icon={<PlayIcon aria-hidden="true" className="h-3.5 w-3.5" />}
                onClick={() => start(sec)}
                aria-keyshortcuts={!running && sec === durationSec ? 'T' : undefined}
                className="gap-1.5 px-3 font-bold tabular-nums"
              >
                {formatClock(sec)}
              </TouchButton>
            ))}
          </div>
          <TouchButton
            variant="primary"
            icon={
              running ? (
                <PauseIcon aria-hidden="true" className="h-3.5 w-3.5" />
              ) : (
                <RotateCcwIcon aria-hidden="true" className="h-3.5 w-3.5" />
              )
            }
            onClick={clear}
            aria-keyshortcuts={running ? 'T' : undefined}
          >
            {running ? t.tools.timerStop : t.tools.timerReset}
          </TouchButton>
        </PageToolbar>
      ) : (
        <p className="text-sm font-semibold text-ink3">{t.tools.timerHostControls}</p>
      )}
    </div>
  );
}
