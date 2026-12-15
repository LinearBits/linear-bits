import { useEffect, useState } from 'react';
import {
  DojoKeyboardFeedback,
  type DojoKeyOutcome,
} from '@/surfaces/learning/dojo/ui/DojoKeyboardFeedback';
import { useVimPlay } from '../canvas/VimGameProvider';

export function KeyboardHud() {
  const { prevKey, currentKey, keyPressCount, error, lastMotionOk } = useVimPlay();
  const [pulse, setPulse] = useState(false);

  useEffect(() => {
    if (!currentKey) return;
    setPulse(true);
    const t = window.setTimeout(() => setPulse(false), 220);
    return () => window.clearTimeout(t);
  }, [currentKey, keyPressCount]);

  const outcome: DojoKeyOutcome = currentKey
    ? error
      ? 'blocked'
      : lastMotionOk
        ? 'ok'
        : null
    : null;

  return (
    <DojoKeyboardFeedback
      previousKey={prevKey}
      currentKey={currentKey}
      pressed={pulse}
      outcome={outcome}
      className="vim-key-hud"
    />
  );
}
