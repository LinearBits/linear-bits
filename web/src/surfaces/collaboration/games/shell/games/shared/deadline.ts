import { useEffect, useState } from 'react';

type DeadlineCountdown = Readonly<{ progress: number; secondsLeft: number }>;

/** Time left before a shared answer deadline, as a ring fraction and whole seconds. */
export function deadlineCountdown(
  deadline: number | null,
  now: number,
  windowMs: number,
): DeadlineCountdown {
  const remainingMs = deadline !== null ? Math.max(0, deadline - now) : windowMs;
  return {
    progress: deadline !== null ? remainingMs / windowMs : 1,
    secondsLeft: Math.ceil(remainingMs / 1000),
  };
}

/** Ticks every client's countdown from the host's shared deadline while a round is open. */
export function useDeadlineCountdown(
  deadline: number | null,
  running: boolean,
  windowMs: number,
): DeadlineCountdown {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running || deadline === null) return;
    const id = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(id);
  }, [running, deadline]);
  return deadlineCountdown(deadline, now, windowMs);
}
