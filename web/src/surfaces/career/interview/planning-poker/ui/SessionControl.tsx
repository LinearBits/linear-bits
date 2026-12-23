/**
 * Header session control. The tool opens into a solo estimate — this popover
 * is the room: a display name, go live, or join by code. Once live it shows
 * the invite link and a leave action. Going live, joining, leaving and the
 * reload rejoin go through `useToolkitSession`, the same path the board's
 * tool rail uses.
 */
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { AlertCircleIcon, XIcon } from 'lucide-react';
import { trapSheetTab } from './pokerFocusTrap';
import { cn } from '@/lib/utils/cn';
import { useCopyFeedback } from '@/hooks/useCopyFeedback';
import { hasConfiguredServer, normalizeRoomCode } from '@/surfaces/collaboration/realtime';
import { TouchButton } from '../chrome';
import { readPlayerName } from '../playerName';
import { pokerShareUrl } from '../share';
import { usePokerStrings } from '../strings';
import { TOOLKIT_COPY, TOOLKIT_ICONS } from '../../toolkit/toolkitCatalog';
import { readRememberedRoom, useToolkitSession } from '../../toolkit/useToolkitSession';

function NameMark({ name }: { name: string }) {
  const letter = [...name.trim()][0]?.toUpperCase() ?? '?';
  return (
    <span
      aria-hidden
      className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-full bg-cyan-600 text-sm font-black text-white"
    >
      {letter}
    </span>
  );
}

function ShareSession({ room, tool }: { room: string; tool?: string | undefined }) {
  const t = usePokerStrings();
  // Timed, like every other copy control: "Copied" used to stay on the button
  // for good, so a second copy (or a failed one) looked the same as the first.
  const { copied, copy: copyUrl } = useCopyFeedback();
  const url = pokerShareUrl(room, tool);
  const copy = () => copyUrl(url);
  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-white/60 bg-white/75 p-3 dark:border-white/10 dark:bg-white/5">
      <span className="text-[0.65rem] font-black uppercase tracking-[0.16em] text-slate-500">
        {t.lobby.roomCode}
      </span>
      <span className="font-mono text-2xl font-black tracking-[0.22em] text-slate-950 dark:text-white">
        {room}
      </span>
      <p className="break-all text-xs font-semibold text-slate-500">{url}</p>
      <TouchButton variant="primary" size="md" onClick={() => void copy()}>
        {copied ? TOOLKIT_COPY.copied : TOOLKIT_COPY.invite}
      </TouchButton>
      <p className="text-xs font-medium text-slate-500">
        {hasConfiguredServer() ? t.waitingRoom.serverHintDeployed : t.waitingRoom.serverHintLan}
      </p>
    </div>
  );
}

export function SessionControl({
  initialCode = '',
  active = true,
  shareTool,
}: {
  initialCode?: string;
  active?: boolean;
  /** Toolkit tool to land invitees on (omitted or 'poker' keeps the plain poker link). */
  shareTool?: string | undefined;
}) {
  const t = usePokerStrings();
  const seeded = normalizeRoomCode(initialCode);
  // A shared link for the room this tab was just in rejoins it after a reload;
  // a link for a different room never auto-joins.
  const session = useToolkitSession({ rejoin: seeded.length >= 4 ? seeded : null });
  const { live, roomCode: room, connecting, error: bannerError, name, nameOk } = session;
  const [open, setOpen] = useState(
    () => seeded.length >= 4 && !(readRememberedRoom() === seeded && !!readPlayerName()),
  );
  const [joinCode, setJoinCode] = useState(seeded);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const joinInputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  const joinReady = nameOk && normalizeRoomCode(joinCode).length >= 4;

  useEffect(() => {
    if (!active) setOpen(false);
  }, [active]);

  // Going live or joining from here opens the popover on the invite link.
  const pendingReveal = useRef(false);
  useEffect(() => {
    if (live && pendingReveal.current) {
      pendingReveal.current = false;
      setOpen(true);
    } else if (pendingReveal.current && bannerError) {
      pendingReveal.current = false;
    }
  }, [live, bannerError]);

  const startSession = async () => {
    if (!nameOk || connecting) return;
    pendingReveal.current = true;
    if (!(await session.start())) pendingReveal.current = false;
  };

  const joinSession = () => {
    if (!joinReady || connecting) return;
    pendingReveal.current = session.join(joinCode);
  };

  const leave = () => {
    setOpen(false);
    session.leave();
  };

  const panelTitle = useMemo(() => (live ? t.poker.sessionLive : TOOLKIT_COPY.goLive), [live, t]);

  // Read through a ref: as a dependency every keystroke in the code field
  // re-ran the focus below, and erasing the code threw focus to the name field.
  const joinCodeRef = useRef(joinCode);
  joinCodeRef.current = joinCode;
  useEffect(() => {
    if (!open) return;
    const focusFrame = requestAnimationFrame(() => {
      const target = live
        ? closeRef.current
        : joinCodeRef.current
          ? joinInputRef.current
          : nameInputRef.current;
      target?.focus();
    });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      cancelAnimationFrame(focusFrame);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, live]);

  const closePanel = () => {
    setOpen(false);
    requestAnimationFrame(() => triggerRef.current?.focus());
  };

  const trapDialogFocus = (event: ReactKeyboardEvent<HTMLDivElement>) =>
    trapSheetTab(event, dialogRef.current);

  const onName = session.setName;
  const GoLive = TOOLKIT_ICONS.goLive;
  const Leave = TOOLKIT_ICONS.leave;

  return (
    <div className="relative shrink-0">
      {live ? (
        <button
          tabIndex={0}
          ref={triggerRef}
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-label={t.poker.session}
          className="inline-flex h-10 items-center gap-2 rounded-2xl border border-emerald-300/50 bg-emerald-50/80 px-3 text-xs font-black text-emerald-800 shadow-sm transition hover:bg-emerald-50 dark:border-emerald-300/25 dark:bg-emerald-400/10 dark:text-emerald-100"
        >
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60 motion-reduce:animate-none" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
          </span>
          <span className="font-mono tracking-[0.18em]">{room}</span>
        </button>
      ) : (
        <button
          tabIndex={0}
          ref={triggerRef}
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-label={TOOLKIT_COPY.goLive}
          className="inline-flex h-10 items-center gap-1.5 rounded-2xl bg-gradient-to-r from-cyan-500 to-teal-500 px-3.5 text-xs font-black text-white shadow-[0_10px_26px_rgba(8,145,178,0.35)] transition hover:brightness-110"
        >
          <GoLive className="h-4 w-4" />
          <span className="hidden sm:inline">{TOOLKIT_COPY.goLive}</span>
        </button>
      )}

      {open && typeof document !== 'undefined'
        ? createPortal(
            <>
              <div
                className="fixed inset-0 z-[90] bg-slate-950/30 backdrop-blur-[1px]"
                onClick={closePanel}
                aria-hidden
              />
              <div
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-label={panelTitle}
                onKeyDown={trapDialogFocus}
                className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-[100] sm:inset-x-auto sm:bottom-auto sm:end-4 sm:top-16 sm:w-[21rem] sm:max-w-[calc(100vw-1.5rem)]"
              >
                <div className="max-h-[min(34rem,calc(100dvh-9rem))] overflow-y-auto rounded-[1.5rem] border border-white/60 bg-white/95 p-3.5 shadow-[0_24px_70px_rgba(15,23,42,0.26)] backdrop-blur-xl dark:border-white/10 dark:bg-slate-950/90">
                  <div className="mb-2.5 flex items-center justify-between">
                    <span className="text-xs font-black uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                      {panelTitle}
                    </span>
                    <button
                      tabIndex={0}
                      ref={closeRef}
                      type="button"
                      onClick={closePanel}
                      aria-label={t.header.close}
                      className="grid h-11 w-11 place-items-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-slate-200"
                    >
                      <XIcon className="h-4 w-4" />
                    </button>
                  </div>

                  {live && room ? (
                    <div className="flex flex-col gap-3">
                      <ShareSession room={room} tool={shareTool} />
                      <TouchButton
                        variant="ghost"
                        size="md"
                        icon={<Leave className="h-4 w-4" />}
                        onClick={leave}
                      >
                        {TOOLKIT_COPY.leave}
                      </TouchButton>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2.5">
                      {bannerError ? (
                        <div className="flex items-start gap-2 rounded-xl border border-red-300/45 bg-red-50/85 p-2.5 text-xs font-semibold text-red-700 dark:border-red-400/25 dark:bg-red-500/10 dark:text-red-200">
                          <AlertCircleIcon className="mt-0.5 h-4 w-4 shrink-0" />
                          <span>{bannerError}</span>
                        </div>
                      ) : null}

                      <div className="flex items-center gap-2.5 rounded-2xl border border-white/60 bg-white/75 p-1.5 pe-3 shadow-sm dark:border-white/10 dark:bg-white/5">
                        {name.trim() ? (
                          <NameMark name={name} />
                        ) : (
                          <div className="h-[34px] w-[34px] shrink-0 rounded-full border-2 border-dashed border-slate-300 dark:border-white/15" />
                        )}
                        <input
                          ref={nameInputRef}
                          value={name}
                          onChange={(event) => onName(event.target.value)}
                          placeholder={t.lobby.yourName}
                          aria-label={t.lobby.yourName}
                          className="min-h-9 min-w-0 flex-1 bg-transparent text-sm font-bold text-slate-900 outline-none placeholder:font-semibold placeholder:text-slate-400 dark:text-white"
                          autoComplete="given-name"
                        />
                      </div>

                      <TouchButton
                        variant="primary"
                        size="lg"
                        busy={connecting}
                        disabled={!nameOk}
                        onClick={() => void startSession()}
                      >
                        {connecting ? TOOLKIT_COPY.goingLive : TOOLKIT_COPY.goLive}
                      </TouchButton>

                      <div className="flex items-center gap-2 text-[0.65rem] font-bold uppercase tracking-[0.14em] text-slate-400">
                        <span className="h-px flex-1 bg-slate-950/10 dark:bg-white/10" />
                        {t.poker.orJoin}
                        <span className="h-px flex-1 bg-slate-950/10 dark:bg-white/10" />
                      </div>

                      <div className="flex gap-2">
                        <input
                          ref={joinInputRef}
                          value={joinCode}
                          onChange={(event) => setJoinCode(normalizeRoomCode(event.target.value))}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') joinSession();
                          }}
                          placeholder={t.lobby.roomCodePlaceholder}
                          aria-label={t.lobby.roomCodePlaceholder}
                          inputMode="text"
                          autoCapitalize="characters"
                          dir="ltr"
                          className={cn(
                            'min-h-11 min-w-0 flex-1 rounded-xl border border-white/60 bg-white/80 text-center font-mono text-base font-black uppercase tracking-[0.24em] text-slate-950 shadow-sm outline-none transition',
                            'focus:border-cyan-400 focus:ring-2 focus:ring-cyan-300/25 dark:border-white/10 dark:bg-white/5 dark:text-white',
                          )}
                        />
                        <TouchButton
                          variant="ghost"
                          size="md"
                          busy={connecting}
                          disabled={!joinReady}
                          onClick={joinSession}
                        >
                          {connecting ? t.lobby.joining : t.lobby.joinRoom}
                        </TouchButton>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </>,
            document.body,
          )
        : null}
    </div>
  );
}
