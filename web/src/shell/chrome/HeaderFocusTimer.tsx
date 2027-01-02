import { useEffect, useState } from 'react';
import { BellRingIcon, PauseIcon, PlayIcon, TimerIcon } from 'lucide-react';
import {
  focusTimerPhase,
  focusTimerRemaining,
  formatFocusTime,
  toggleFocusTimer,
  useFocusTimer,
} from '@/store/focusTimer';
import './headerQuickActions.css';

export const FOCUS_PRESETS = [
  { minutes: 15, label: 'Quick sprint' },
  { minutes: 25, label: 'Focus block' },
  { minutes: 45, label: 'Long block' },
  { minutes: 5, label: 'Short break' },
] as const;

const PHASE_ICON = {
  idle: TimerIcon,
  running: PauseIcon,
  paused: PlayIcon,
  done: BellRingIcon,
} as const;

/** Re-renders each second up to `endsAt`, and at once when the tab comes back. */
function useNowUntil(endsAt: number | null): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (endsAt === null) return undefined;
    const tick = () => {
      const at = Date.now();
      setNow(at);
      if (at >= endsAt) stop();
    };
    const timer = window.setInterval(tick, 1000);
    const stop = () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
    document.addEventListener('visibilitychange', tick);
    tick();
    return stop;
  }, [endsAt]);
  return now;
}

function useFocusTimerView() {
  const timer = useFocusTimer();
  const now = useNowUntil(timer.endsAt);
  const phase = focusTimerPhase(timer, now);
  const name = {
    idle: `Focus, start ${timer.minutes} minute timer`,
    running: 'Pause focus timer',
    paused: 'Resume focus timer',
    done: 'Time’s up, reset focus timer',
  }[phase];
  return {
    timer,
    phase,
    name,
    Icon: PHASE_ICON[phase],
    time: phase === 'done' ? 'Time’s up' : formatFocusTime(focusTimerRemaining(timer, now)),
  };
}

/** The timer alone, on screen only while one is set; the Start menu holds its lengths. */
export function FocusTimerChip({ onCleared }: { onCleared: () => void }) {
  const { phase, name, Icon, time } = useFocusTimerView();
  if (phase === 'idle') return null;
  return (
    <div className="app-header-quick__timer" data-phase={phase}>
      <button
        type="button"
        tabIndex={0}
        className="app-header-quick__btn"
        aria-label={name}
        title={name}
        onClick={() => {
          toggleFocusTimer();
          if (phase === 'done') onCleared();
        }}
      >
        <Icon className="app-header-quick__icon" aria-hidden="true" />
        <span className="app-header-quick__time">{time}</span>
      </button>
      <span className="sr-only" role="status">
        {phase === 'done' ? 'Focus timer finished' : ''}
      </span>
    </div>
  );
}
