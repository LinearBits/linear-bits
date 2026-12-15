import { useEffect, useId, useRef, useState } from 'react';
import { usePlatformHost } from '@linearbits/sdk';

export default function SettingsTab() {
  const host = usePlatformHost();
  const hintId = useId();
  const [enabled, setEnabled] = useState(() => host.state.getLocal<boolean>('enabled', true));
  const chosen = useRef(false);

  // Signed-in members keep the choice on their account so it follows them to
  // other devices; the browser copy covers guests and the first paint.
  useEffect(() => {
    if (!host.state.available) return undefined;
    let active = true;
    host.state
      .readCloud<boolean>('enabled')
      .then((saved) => {
        if (active && !chosen.current && typeof saved === 'boolean') setEnabled(saved);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [host]);

  const onToggle = (next: boolean) => {
    chosen.current = true;
    setEnabled(next);
    host.state.setLocal('enabled', next);
    if (host.state.available) {
      const failed = () => host.notify('Could not save this setting to your account.', 'error');
      host.state.writeCloud('enabled', next).then((saved) => {
        if (!saved) failed();
      }, failed);
    }
  };

  return (
    <div className="flex flex-col gap-1 p-4">
      <label className="flex min-h-8 cursor-pointer items-center justify-between gap-3 text-sm text-ink">
        Enable Starter
        <span className="relative inline-flex shrink-0 rtl:-scale-x-100">
          <input
            type="checkbox"
            checked={enabled}
            aria-describedby={hintId}
            onChange={(event) => onToggle(event.target.checked)}
            className="peer sr-only"
          />
          <span
            aria-hidden="true"
            className="h-5 w-9 rounded-full border border-edge2 bg-panel2 transition-colors peer-checked:border-transparent peer-checked:bg-accent peer-focus-visible:ring-2 peer-focus-visible:ring-accent/70 motion-reduce:transition-none"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-0.5 size-3.5 -translate-y-1/2 rounded-full bg-ink3 shadow transition-transform peer-checked:translate-x-[1.125rem] peer-checked:bg-accent-ink motion-reduce:transition-none"
          />
        </span>
      </label>
      <p id={hintId} className="text-xs text-ink3">
        {host.state.available
          ? 'Saved to your account, so it follows you to other devices.'
          : 'Saved in this browser.'}
      </p>
    </div>
  );
}
