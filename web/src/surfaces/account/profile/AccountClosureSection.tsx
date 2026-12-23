import { useLayoutEffect, useRef, useState } from 'react';
import { AlertTriangleIcon, DownloadIcon, Loader2Icon, Trash2Icon } from 'lucide-react';
import { Admonition } from '@linearbits/design/ui/Admonition';
import { focusRing } from '@linearbits/design/ui/typography';
import { IconChip } from '@/components/shared/profileUi';
import { closeMyAccount, exportMyData } from '@/platform/api/profileApi';
import { useAuth } from '@/shell/auth';
import { cn } from '@/lib/utils/cn';
import { resolveAdminRole } from '@linearbits/shared';
import { humanizeRequestError } from '@/shell/auth/humanizeRequestError';

const btn = cn(
  'inline-flex min-h-10 max-w-full items-center gap-2 whitespace-normal text-start pointer-coarse:min-h-11 rounded-[var(--pf-radius-ctl)] border border-border-control bg-control px-3 py-2 text-sm font-semibold text-foreground-light shadow-theme-xs transition hover:border-border-control-hover hover:bg-surface-200 hover:text-ink active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 touch-manipulation',
  focusRing,
);

/** What an account without an email types; mirrors profile.CloseAccountPhrase. */
const CLOSE_ACCOUNT_PHRASE = 'close my account';
/** The server accepts a sign-in this recent (closureReauthWindow). */
const REAUTH_WINDOW_MS = 10 * 60_000;

function downloadJson(data: unknown, filename: string) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Revoking immediately can cancel the download in Safari/Firefox; defer
  // cleanup long enough for the browser to consume the blob URL.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function AccountClosureSection() {
  const {
    profile,
    completeAccountClosure,
    providers,
    startPhoneOtp,
    verifyPhoneOtp,
    signInWithWallet,
    signInPassword,
    startGoogleSignIn,
    startGitHubSignIn,
  } = useAuth();
  const email = profile?.email?.trim() ?? '';
  // Phone and wallet accounts have no email to type back: they confirm with the
  // phrase after signing in again, which the server requires to be recent.
  const emailless = email === '';
  const phoneReauth = Boolean(providers?.phone?.enabled && providers.phone.channels.length > 0);
  const walletReauth = Boolean(providers?.wallet?.enabled);
  const googleReauth = Boolean(providers?.google?.enabled);
  const githubReauth = Boolean(providers?.github?.enabled);
  const staffAccount = resolveAdminRole(profile) !== null;
  const accountId = profile?.id ?? null;
  const accountVisitRef = useRef({ accountId, generation: 0 });
  if (accountVisitRef.current.accountId !== accountId) {
    accountVisitRef.current = { accountId, generation: accountVisitRef.current.generation + 1 };
  }
  const active = useRef(true);
  useLayoutEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);

  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState('');
  const [reason, setReason] = useState('');
  const [closing, setClosing] = useState(false);
  const [closeError, setCloseError] = useState('');
  const [reauthAt, setReauthAt] = useState<number | null>(null);
  // An email account is asked to sign in again only once the server finds the
  // session's sign-in too old; a fresh sign-in closes without the extra step.
  const [reauthNeeded, setReauthNeeded] = useState(false);
  const [password, setPassword] = useState('');
  const [reauthBusy, setReauthBusy] = useState(false);
  const [reauthError, setReauthError] = useState('');
  const [phone, setPhone] = useState('');
  const [otpChallengeId, setOtpChallengeId] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const lastAccountIdRef = useRef(accountId);

  useLayoutEffect(() => {
    if (lastAccountIdRef.current === accountId) return;
    lastAccountIdRef.current = accountId;
    setExporting(false);
    setExportError('');
    setOpen(false);
    setConfirm('');
    setReason('');
    setClosing(false);
    setCloseError('');
    setReauthAt(null);
    setReauthNeeded(false);
    setPassword('');
    setReauthBusy(false);
    setReauthError('');
    setPhone('');
    setOtpChallengeId(null);
    setOtpCode('');
  }, [accountId]);

  /** Runs one re-confirmation step; a fresh sign-in arms the close button. */
  const runReauth = async (
    step: () => Promise<{ error?: string; challengeId?: string }>,
    onDone: (result: { challengeId?: string }) => void,
  ) => {
    if (!accountId) return;
    const visit = accountVisitRef.current.generation;
    setReauthBusy(true);
    setReauthError('');
    let result: { error?: string; challengeId?: string };
    try {
      result = await step();
    } catch {
      // A wallet extension or OTP call that throws instead of answering must
      // not leave the form busy with no way back.
      result = { error: 'Could not confirm it is you. Please try again.' };
    }
    if (!active.current || visit !== accountVisitRef.current.generation) return;
    setReauthBusy(false);
    if (result.error) {
      setReauthError(
        humanizeRequestError(result, 'Could not confirm it is you. Please try again.'),
      );
      return;
    }
    onDone(result);
  };

  const sendPhoneCode = () =>
    runReauth(
      () => startPhoneOtp(phone.trim().replace(/[\s().-]/g, ''), providers.phone.channels[0]!),
      (result) => {
        setOtpChallengeId(result.challengeId ?? null);
        setOtpCode('');
      },
    );
  const verifyPhoneCode = () =>
    runReauth(
      () => verifyPhoneOtp(otpChallengeId ?? '', otpCode.trim()),
      () => {
        setOtpChallengeId(null);
        setOtpCode('');
        setReauthAt(Date.now());
      },
    );
  const signWithWallet = () =>
    runReauth(
      () => signInWithWallet(),
      () => setReauthAt(Date.now()),
    );
  const confirmPassword = () =>
    runReauth(
      () => signInPassword(email, password),
      () => {
        setPassword('');
        setCloseError('');
        setReauthAt(Date.now());
      },
    );
  /** OAuth leaves the page and returns here with a fresh session. */
  const signInAgain = (start: () => { error?: string }) => {
    setReauthError('');
    const result = start();
    if (result.error) {
      setReauthError(
        humanizeRequestError(result, 'Could not confirm it is you. Please try again.'),
      );
    }
  };

  const runExport = async () => {
    if (!accountId) return;
    const visit = accountVisitRef.current.generation;
    setExporting(true);
    setExportError('');
    const res = await exportMyData(accountId);
    if (!active.current || visit !== accountVisitRef.current.generation) return;
    setExporting(false);
    if (!res.ok) {
      setExportError(humanizeRequestError(res, 'Could not build your export'));
      return;
    }
    // Named after the product, not the repo the code lives in.
    downloadJson(res.data, 'linear-bits-export.json');
  };

  const runClose = async () => {
    if (!accountId || staffAccount) return;
    const visit = accountVisitRef.current.generation;
    setClosing(true);
    setCloseError('');
    const res = await closeMyAccount(confirm, reason);
    if (!active.current || visit !== accountVisitRef.current.generation) return;
    if (!res.ok) {
      setClosing(false);
      // The server found the sign-in too old: ask for a fresh one.
      if (/sign in again/i.test(res.error)) {
        setReauthAt(null);
        setReauthNeeded(true);
      }
      // closeMyAccount carries no status, so this classifies by text: the
      // server's own "…nothing was deleted — please try again" is shown as
      // written, and only a dropped connection gets the transport copy.
      setCloseError(
        humanizeRequestError(res, 'Could not finish closing your account. Please try again.'),
      );
      return;
    }
    completeAccountClosure(accountId);
    window.location.assign('/');
  };

  const reauthFresh = reauthAt !== null && Date.now() - reauthAt < REAUTH_WINDOW_MS;
  const confirmMatches = emailless
    ? confirm.trim().replace(/\s+/g, ' ').toLowerCase() === CLOSE_ACCOUNT_PHRASE && reauthFresh
    : confirm.trim().toLowerCase() === email.toLowerCase() && (!reauthNeeded || reauthFresh);

  return (
    <section className="pf-cq min-w-0 [overflow-wrap:anywhere]" aria-label="Your data">
      <div className="pf-cq-grid-sm grid items-start gap-4">
        <div className="pf-card">
          <div className="pf-card__head">
            <IconChip icon={DownloadIcon} />
            <div className="min-w-0 flex-1">
              <h3 className="pf-card__title">Export your data</h3>
              <p className="pf-card__desc">
                Your account details, plan, settings, and every support request you have sent — as
                one JSON file you can keep.
              </p>
            </div>
          </div>
          <button
            tabIndex={exporting ? -1 : 0}
            type="button"
            className={cn(btn, 'mt-4')}
            disabled={exporting}
            onClick={() => void runExport()}
          >
            {exporting ? (
              <Loader2Icon className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <DownloadIcon className="h-4 w-4" aria-hidden="true" />
            )}
            Download my data
          </button>
          {exportError ? (
            <Admonition
              type="destructive"
              layout="vertical"
              role="alert"
              className="mt-3"
              description={exportError}
            />
          ) : null}
        </div>

        <div className="pf-card" data-tone="danger" data-hue="rose">
          <div className="pf-card__head">
            <IconChip icon={AlertTriangleIcon} />
            <div className="min-w-0 flex-1">
              <h3 className="pf-card__title">Close your account</h3>
              <p className="pf-card__desc">
                Permanently removes your name, email, and sign-in from this account. Any active
                subscription is canceled first, so you will not be billed again. This cannot be
                undone — export your data first if you want to keep it.
              </p>
            </div>
          </div>

          {staffAccount ? (
            <p className="mt-4 text-xs text-ink3">
              This staff account requires help from another administrator to close.
            </p>
          ) : emailless && !phoneReauth && !walletReauth ? (
            <p className="mt-4 text-xs text-ink3">
              This account has no email on file, and phone and wallet sign-in are unavailable right
              now, so we cannot confirm it is you here. Send us a support request above and we will
              close it for you.
            </p>
          ) : !open ? (
            <button
              tabIndex={0}
              type="button"
              className={cn(btn, 'mt-4')}
              onClick={() => setOpen(true)}
            >
              <Trash2Icon className="h-4 w-4" aria-hidden="true" /> Close my account
            </button>
          ) : (
            <div className="mt-4 space-y-3">
              {emailless || reauthNeeded ? (
                <div className="pf-inset space-y-2.5">
                  <p className="text-xs text-ink3">
                    {emailless
                      ? 'This account signs in without an email. Confirm it is you by signing in again with your phone or wallet, then close it within 10 minutes.'
                      : 'Confirm it is you by entering your password, or by signing in again the way you usually do, then close the account within 10 minutes.'}
                  </p>
                  {!emailless ? (
                    <>
                      <div className="flex flex-wrap items-end gap-2">
                        <label className="block min-w-0 flex-[1_1_12rem]">
                          <span className="pf-label">Password</span>
                          <input
                            className="pf-input"
                            value={password}
                            type="password"
                            autoComplete="current-password"
                            disabled={reauthBusy || closing}
                            onChange={(e) => setPassword(e.target.value)}
                          />
                        </label>
                        <button
                          tabIndex={0}
                          type="button"
                          className={btn}
                          disabled={reauthBusy || closing || password === ''}
                          onClick={() => void confirmPassword()}
                        >
                          Confirm password
                        </button>
                      </div>
                      {googleReauth ? (
                        <button
                          tabIndex={reauthBusy || closing ? -1 : 0}
                          type="button"
                          className={btn}
                          disabled={reauthBusy || closing}
                          onClick={() => signInAgain(startGoogleSignIn)}
                        >
                          Sign in again with Google
                        </button>
                      ) : null}
                      {githubReauth ? (
                        <button
                          tabIndex={reauthBusy || closing ? -1 : 0}
                          type="button"
                          className={btn}
                          disabled={reauthBusy || closing}
                          onClick={() => signInAgain(startGitHubSignIn)}
                        >
                          Sign in again with GitHub
                        </button>
                      ) : null}
                    </>
                  ) : null}
                  {emailless && phoneReauth ? (
                    otpChallengeId === null ? (
                      <div className="flex flex-wrap items-end gap-2">
                        <label className="block min-w-0 flex-[1_1_12rem]">
                          <span className="pf-label">Phone number</span>
                          <input
                            className="pf-input"
                            value={phone}
                            type="tel"
                            autoComplete="tel"
                            disabled={reauthBusy || closing}
                            onChange={(e) => setPhone(e.target.value)}
                          />
                        </label>
                        <button
                          tabIndex={0}
                          type="button"
                          className={btn}
                          disabled={reauthBusy || closing || phone.trim() === ''}
                          onClick={() => void sendPhoneCode()}
                        >
                          Send code
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-end gap-2">
                        <label className="block min-w-0 flex-[1_1_12rem]">
                          <span className="pf-label">Code from your phone</span>
                          <input
                            className="pf-input"
                            value={otpCode}
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            disabled={reauthBusy || closing}
                            onChange={(e) => setOtpCode(e.target.value)}
                          />
                        </label>
                        <button
                          tabIndex={0}
                          type="button"
                          className={btn}
                          disabled={reauthBusy || closing || otpCode.trim() === ''}
                          onClick={() => void verifyPhoneCode()}
                        >
                          Verify
                        </button>
                      </div>
                    )
                  ) : null}
                  {emailless && walletReauth ? (
                    <button
                      tabIndex={reauthBusy || closing ? -1 : 0}
                      type="button"
                      className={btn}
                      disabled={reauthBusy || closing}
                      onClick={() => void signWithWallet()}
                    >
                      Sign with my wallet
                    </button>
                  ) : null}
                  {reauthBusy ? (
                    <Loader2Icon className="h-4 w-4 animate-spin text-ink3" aria-hidden="true" />
                  ) : null}
                  {reauthError ? (
                    <p role="alert" className="text-xs text-bad">
                      {reauthError}
                    </p>
                  ) : null}
                  {reauthFresh ? (
                    <p role="status" className="text-xs text-ink2">
                      Confirmed. Close the account within 10 minutes.
                    </p>
                  ) : null}
                </div>
              ) : null}
              <label className="block">
                <span className="pf-label">
                  Type{' '}
                  <span className="select-all font-mono [overflow-wrap:anywhere]">
                    {emailless ? CLOSE_ACCOUNT_PHRASE : email}
                  </span>{' '}
                  to confirm
                </span>
                <input
                  className="pf-input"
                  value={confirm}
                  autoComplete="off"
                  disabled={closing}
                  onChange={(e) => setConfirm(e.target.value)}
                />
              </label>
              <label className="block">
                <span className="pf-label">Anything we should know? (optional)</span>
                <input
                  className="pf-input"
                  value={reason}
                  maxLength={500}
                  disabled={closing}
                  onChange={(e) => setReason(e.target.value)}
                />
              </label>
              {closeError ? (
                <Admonition
                  type="destructive"
                  layout="vertical"
                  role="alert"
                  description={closeError}
                />
              ) : null}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  tabIndex={!confirmMatches || closing ? -1 : 0}
                  type="button"
                  className={cn(
                    'inline-flex max-w-full items-center gap-2 whitespace-normal rounded-[var(--pf-radius-ctl)] border border-bad/40 text-start pointer-coarse:min-h-11 bg-bad/10 px-3 py-2 text-sm font-semibold text-bad shadow-theme-xs transition hover:bg-bad/20 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 touch-manipulation',
                    focusRing,
                  )}
                  disabled={!confirmMatches || closing}
                  onClick={() => void runClose()}
                >
                  {closing ? (
                    <Loader2Icon className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : null}
                  Permanently close my account
                </button>
                <button
                  tabIndex={closing ? -1 : 0}
                  type="button"
                  className={btn}
                  disabled={closing}
                  onClick={() => {
                    setOpen(false);
                    setConfirm('');
                    setPassword('');
                    setCloseError('');
                    setReauthError('');
                    setOtpChallengeId(null);
                    setOtpCode('');
                  }}
                >
                  Keep my account
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
