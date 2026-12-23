import { cn } from '@linearbits/shared/ui/cn';
import { CloudIcon, HardDriveIcon } from 'lucide-react';

/** Where Profile explains, and lets the learner change, where learning is saved. */
const LEARNING_DATA_PROFILE_HREF = '/profile#data';
const actionClassName =
  'font-semibold text-accent underline-offset-2 hover:underline outline-none focus-visible:ring-2 focus-visible:ring-accent/70 focus-visible:ring-offset-2 focus-visible:ring-offset-bg';

export interface SaveToAccountNoticeAccess {
  readonly canMark: boolean;
  readonly canSave: boolean;
  readonly savesToAccount: boolean;
  readonly needsSignIn: boolean;
  readonly pending: boolean;
  readonly planUnresolved: boolean;
  readonly requireAccount: () => boolean;
}

/**
 * Pure notice beside a surface whose work is saved locally instead of in the account.
 */
export function SaveToAccountNotice({
  access,
  what = 'your work',
  className,
}: {
  readonly access: SaveToAccountNoticeAccess;
  readonly what?: string | undefined;
  readonly className?: string | undefined;
}) {
  if (!access.canSave || access.savesToAccount || access.pending || access.planUnresolved) {
    return null;
  }
  const chosen = access.canMark && !access.needsSignIn;
  const Icon = chosen ? HardDriveIcon : CloudIcon;
  return (
    <p
      role="note"
      data-save-to-account-hint={chosen ? 'device' : access.needsSignIn ? 'guest' : 'free'}
      className={cn(
        'm-0 inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs leading-snug text-ink3',
        className,
      )}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
      <span>
        {chosen
          ? `Kept on this device, as you chose.`
          : `Saved in this browser, not in your account.`}
      </span>
      {chosen ? (
        <a href={LEARNING_DATA_PROFILE_HREF} className={actionClassName}>
          Change
        </a>
      ) : (
        <button
          tabIndex={0}
          type="button"
          onClick={() => access.requireAccount()}
          className={actionClassName}
          aria-label={
            access.needsSignIn
              ? `Sign in and get Pro to save ${what} to your account`
              : `Get Pro to save ${what} to your account`
          }
        >
          {access.needsSignIn ? 'Sign in & go Pro to keep it' : 'Keep it with Pro'}
        </button>
      )}
    </p>
  );
}
