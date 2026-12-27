import { useEffect, useId, useState } from 'react';
import {
  BellRingIcon,
  CheckIcon,
  ChevronDownIcon,
  PauseIcon,
  PlayIcon,
  RotateCcwIcon,
  TimerIcon,
} from 'lucide-react';
import {
  focusTimerPhase,
  focusTimerRemaining,
  formatFocusTime,
  resetFocusTimer,
  startFocusTimer,
  toggleFocusTimer,
  useFocusTimer,
} from '@/store/focusTimer';
import { HeaderMenuPanel } from './HeaderMenuPanel';
import { useHeaderSplitMenu } from './useHeaderSplitMenu';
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

/** A focus block that keeps counting across pages, reloads and tabs. */
export function HeaderFocusTimer() {
  const { timer, phase, name, Icon, time } = useFocusTimerView();
  const menuId = useId();
  const canReset = phase !== 'idle';
  const count = FOCUS_PRESETS.length + (canReset ? 1 : 0);
  const menu = useHeaderSplitMenu(count, {
    align: 'right',
    panelWidth: 224,
    expandOnHover: false,
  });

  const choose = (run: () => void) => () => {
    menu.close();
    menu.caretRef.current?.focus();
    run();
  };

  return (
    <div
      ref={menu.shellRef}
      className="app-header-quick__timer"
      data-phase={phase}
      onBlur={menu.onMenuBlur}
    >
      <button
        type="button"
        tabIndex={0}
        className="app-header-quick__btn"
        aria-label={name}
        title={name}
        onClick={() => toggleFocusTimer()}
      >
        <Icon className="app-header-quick__icon" aria-hidden="true" />
        {phase === 'idle' ? <span className="app-header-quick__label">Focus</span> : null}
        <span className="app-header-quick__time">{time}</span>
      </button>
      <button
        ref={menu.caretRef}
        type="button"
        tabIndex={0}
        className="app-header-quick__btn app-header-quick__caret"
        aria-label="Focus timer length"
        title="Focus timer length"
        aria-haspopup="menu"
        aria-expanded={menu.open}
        aria-controls={menu.open ? menuId : undefined}
        onClick={menu.onCaretClick}
        onKeyDown={menu.onCaretKeyDown}
      >
        <ChevronDownIcon aria-hidden="true" />
      </button>
      <span className="sr-only" role="status">
        {phase === 'done' ? 'Focus timer finished' : ''}
      </span>

      <HeaderMenuPanel
        open={menu.open && Boolean(menu.panelStyle)}
        ref={menu.panelRef}
        id={menuId}
        aria-label="Focus timer length"
        className="app-header-memory-menu"
        style={menu.panelStyle}
        onKeyDown={menu.onMenuKeyDown}
      >
        {FOCUS_PRESETS.map(({ minutes, label }, index) => (
          <button
            key={minutes}
            type="button"
            data-header-menu-item
            role="menuitem"
            tabIndex={index === menu.focusIndex ? 0 : -1}
            className="app-header-memory-menu__row"
            data-active={timer.minutes === minutes ? '' : undefined}
            onClick={choose(() => startFocusTimer(minutes))}
          >
            <TimerIcon className="app-header-memory-menu__icon" aria-hidden />
            <span className="app-header-memory-menu__copy">
              <span className="app-header-memory-menu__label">{label}</span>
              <span className="app-header-memory-menu__desc">{minutes} minutes</span>
            </span>
            {timer.minutes === minutes ? (
              <CheckIcon className="app-header-menu__current" aria-hidden="true" />
            ) : null}
          </button>
        ))}
        {canReset ? (
          <button
            type="button"
            data-header-menu-item
            role="menuitem"
            tabIndex={menu.focusIndex === FOCUS_PRESETS.length ? 0 : -1}
            className="app-header-memory-menu__row"
            onClick={choose(resetFocusTimer)}
          >
            <RotateCcwIcon className="app-header-memory-menu__icon" aria-hidden />
            <span className="app-header-memory-menu__copy">
              <span className="app-header-memory-menu__label">Reset timer</span>
            </span>
          </button>
        ) : null}
      </HeaderMenuPanel>
    </div>
  );
}
