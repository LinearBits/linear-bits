import { useState } from 'react';
import type { AccountSaveStatus } from './accountSaveMode';

const MESSAGES: Partial<Record<AccountSaveStatus, string>> = {
  error:
    "Couldn't load your saved progress. New changes stay on this device and are added once it loads.",
  unconfirmed: "Couldn't confirm your plan. Changes stay on this device for now.",
  unsent: "Some changes haven't reached your account. They're kept on this device.",
  overflow:
    "Some notes on this device don't fit in your account's notes. Shorten the saved notes, then try again.",
};

/** Shown only when the learner's work is not safely in the place they expect. */
export function AccountSaveNotice({
  status,
  onRetry,
}: {
  status: AccountSaveStatus;
  onRetry: () => Promise<void>;
}) {
  const [retrying, setRetrying] = useState(false);
  const message = MESSAGES[status];
  if (!message) return null;
  return (
    <div
      role="status"
      data-testid="account-save-notice"
      className="flex flex-wrap items-center gap-2 border-b border-edge bg-panel px-4 py-2 text-xs text-ink2"
    >
      <span>{message}</span>
      <button
        tabIndex={retrying ? -1 : 0}
        type="button"
        className="font-semibold text-accent hover:underline disabled:opacity-50"
        disabled={retrying}
        onClick={() => {
          setRetrying(true);
          void onRetry().finally(() => setRetrying(false));
        }}
      >
        {retrying ? 'Trying again…' : 'Try again'}
      </button>
    </div>
  );
}
