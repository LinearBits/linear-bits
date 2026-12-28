import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import {
  ArrowLeftIcon,
  CheckIcon,
  CopyIcon,
  EyeIcon,
  Gamepad2Icon,
  KeyRoundIcon,
  Loader2Icon,
  WrenchIcon,
} from 'lucide-react';
import { PageStack } from '@linearbits/sdk/ui';
import { announce, focusRing } from '@linearbits/sdk/ui';
import { copyText } from '@/platform/clipboard';
import { cn } from '@linearbits/shared/ui/cn';
import { useGamesNav } from '../../lib/navigation/GamesNav';
import { readLobbyPlayerName, writeLobbyPlayerName } from '../../store/games/lobbyPrefs';
import { getArcadeStrings, useGamesLocale } from '../locale';
import { useGameRoom } from '../net/useGameRoom';
import { preparePlayer, useAuth } from '../auth';
import { getPersonalRoomCode } from '../../platform';
import { fetchNewRoomCode, hasConfiguredServer, normalizeRoomCode } from '@linearbits/realtime';
import { TouchButton } from '../ui/gamesUi';
import type { ToolId } from '../tools/toolsCatalog';
import { isToolId } from '../tools/toolsCatalog';
import { useCopiedFlag } from './useCopiedFlag';
import { LobbyError, NameField } from './lobbyParts';

const CAPACITIES = [2, 4, 6, 8];

/** Pre-connection screen: pick a name, then create or join a room — compact. */
export function Lobby({
  prefillRoom,
  tool,
  initialTab,
  onBack,
}: {
  prefillRoom?: string | undefined;
  tool?: ToolId | null;
  /** Which tab opens first. An invite code always wins. */
  initialTab?: 'create' | 'join' | undefined;
  onBack?: (() => void) | undefined;
}) {
  const { locale } = useGamesLocale();
  const t = useMemo(() => getArcadeStrings(locale), [locale]);
  const { connect, disconnect, status, error } = useGameRoom();
  const auth = useAuth();
  const nav = useGamesNav();
  const [name, setName] = useState(() => readLobbyPlayerName() || auth.profile?.display_name || '');
  const [joinCode, setJoinCode] = useState(prefillRoom ?? '');
  const [tab, setTab] = useState<'create' | 'join'>(
    prefillRoom ? 'join' : (initialTab ?? 'create'),
  );
  const [capacity, setCapacity] = useState(2);
  const [createError, setCreateError] = useState<string | null>(null);
  const [copiedCode, markCopiedCode] = useCopiedFlag(2000);
  // Held from the first tap until the socket takes over, so a slow sign-in or
  // room-code fetch can't be double-submitted into two rooms.
  const [pending, setPending] = useState(false);
  const pendingRef = useRef(false);
  const capacityLabelId = useId();
  const headingId = useId();
  const roomInputId = useId();
  const personalRoomCode = useMemo(() => getPersonalRoomCode(), []);
  const nameOk = name.trim().length > 0;
  const configuredServer = hasConfiguredServer();
  const isTool = isToolId(tool);
  const toolTitle = tool === 'shared-timer' ? t.tools.timerName : t.tools.title;
  const toolTagline = tool === 'shared-timer' ? t.tools.timerTagline : t.lobby.subtitle;

  useEffect(() => {
    if (prefillRoom) {
      setJoinCode(prefillRoom);
      setTab('join');
    }
  }, [prefillRoom]);

  const prepare = async () => {
    writeLobbyPlayerName(name.trim());
    await preparePlayer(auth, name.trim());
  };

  const runOnce = async (task: () => Promise<void>, fallbackError: string) => {
    if (pendingRef.current) return;
    pendingRef.current = true;
    setPending(true);
    setCreateError(null);
    try {
      await task();
    } catch (e) {
      setCreateError(e instanceof Error ? e.message : fallbackError);
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  };

  const createRoom = async () => {
    if (!nameOk) return;
    await runOnce(async () => {
      await prepare();
      const code = await fetchNewRoomCode();
      nav.showRoom(code);
      connect(code, name.trim(), { capacity });
    }, t.lobby.createRoomError);
  };

  const hostPersonalRoom = async () => {
    if (!nameOk) return;
    await runOnce(async () => {
      await prepare();
      const code = normalizeRoomCode(personalRoomCode);
      nav.showRoom(code);
      connect(code, name.trim(), { capacity });
    }, t.lobby.createRoomError);
  };

  const copyPersonalCode = async () => {
    const code = normalizeRoomCode(personalRoomCode);
    const copied = () => {
      markCopiedCode();
      announce(t.lobby.codeCopied);
    };
    if (await copyText(nav.roomUrl(code))) copied();
    else if (await copyText(code)) copied();
  };

  const joinRoom = async (asSpectator = false) => {
    const code = normalizeRoomCode(joinCode);
    if (!nameOk || code.length < 4) return;
    await runOnce(async () => {
      await prepare();
      nav.showRoom(code);
      connect(code, name.trim(), { asSpectator });
    }, t.lobby.joinRoomError);
  };

  const connecting = status === 'connecting';
  const busy = pending || connecting;

  const submitJoin = () => {
    if (!busy) void joinRoom(false);
  };
  const submitTab = () => {
    if (tab === 'join') submitJoin();
    else if (!busy) void createRoom();
  };
  const bannerError =
    createError ?? (error && (status === 'error' || status === 'full') ? error : null);
  const joinReady = nameOk && normalizeRoomCode(joinCode).length >= 4;

  return (
    <PageStack tight className="game-lobby-shell mx-auto w-full max-w-md p-4 sm:p-5">
      {onBack ? (
        <button
          tabIndex={0}
          type="button"
          onClick={onBack}
          className={cn(
            focusRing,
            '-mb-0.5 inline-flex min-h-11 w-fit items-center gap-1 rounded-md text-xs font-semibold text-ink3 transition hover:text-ink motion-reduce:transition-none',
          )}
        >
          <ArrowLeftIcon aria-hidden="true" className="h-4 w-4 rtl:-scale-x-100" />
          {t.landing.back}
        </button>
      ) : null}

      <header className="flex items-start gap-3 border-b border-edge pb-4">
        <span
          aria-hidden="true"
          className="grid size-11 shrink-0 place-items-center rounded-lg border border-[var(--eg-brand-line)] bg-[var(--eg-brand-soft)] text-[var(--eg-brand-ink)]"
        >
          {isTool ? <WrenchIcon className="size-5" /> : <Gamepad2Icon className="size-5" />}
        </span>
        <div className="min-w-0 break-words">
          <span className="block text-xs font-medium text-ink3">
            {isTool ? t.tools.title : t.lobby.heroEyebrow}
          </span>
          <h2
            id={headingId}
            className="text-lg font-semibold leading-tight tracking-tight text-ink"
          >
            {isTool ? toolTitle : t.lobby.heroTitle}
          </h2>
          <p className="mt-1 text-sm leading-snug text-ink2">
            {isTool ? toolTagline : t.lobby.subtitle}
          </p>
        </div>
      </header>

      {bannerError ? <LobbyError message={bannerError} /> : null}

      <NameField name={name} onChange={setName} label={t.lobby.yourName} onSubmit={submitTab} />

      <div
        role="group"
        aria-labelledby={headingId}
        className="grid grid-cols-2 gap-1 rounded-lg border border-edge bg-panel2 p-1"
      >
        <SegTab active={tab === 'create'} onClick={() => setTab('create')}>
          {t.lobby.createTab}
        </SegTab>
        <SegTab active={tab === 'join'} onClick={() => setTab('join')}>
          {t.lobby.joinTab}
        </SegTab>
      </div>

      {tab === 'create' ? (
        <PageStack tight>
          <div className="flex flex-wrap items-center gap-2">
            <span id={capacityLabelId} className="text-sm font-medium text-ink2">
              {t.room.capacity}
            </span>
            <div
              role="group"
              aria-labelledby={capacityLabelId}
              className="ms-auto flex flex-wrap gap-1 rounded-lg border border-edge bg-panel2 p-1"
            >
              {CAPACITIES.map((c) => (
                <button
                  tabIndex={0}
                  key={c}
                  type="button"
                  onClick={() => setCapacity(c)}
                  aria-pressed={capacity === c}
                  className={cn(
                    focusRing,
                    'erp-num size-11 touch-manipulation rounded-md text-center text-sm font-semibold transition motion-reduce:transition-none',
                    capacity === c ? 'bg-ink text-bg shadow-sm' : 'text-ink3 hover:text-ink',
                  )}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          <TouchButton
            variant="primary"
            size="lg"
            busy={busy}
            disabled={!nameOk}
            onClick={() => void createRoom()}
          >
            {busy ? t.lobby.creatingRoom : t.lobby.createRoom}
          </TouchButton>

          <div className="flex items-center gap-2 rounded-xl border border-edge bg-panel/55 px-2.5 py-1.5 shadow-sm">
            <button
              tabIndex={!nameOk || busy ? -1 : 0}
              type="button"
              onClick={() => void hostPersonalRoom()}
              disabled={!nameOk || busy}
              className={cn(
                focusRing,
                'flex min-h-11 min-w-0 flex-1 flex-wrap items-center gap-2 rounded-lg text-start disabled:opacity-50',
              )}
            >
              <KeyRoundIcon
                aria-hidden="true"
                className="h-4 w-4 shrink-0 text-[var(--eg-brand-ink)]"
              />
              <span className="text-xs font-semibold text-ink2">{t.lobby.hostMyRoom}</span>
              <span
                dir="ltr"
                className="ms-auto shrink-0 font-mono text-sm font-black tracking-[0.2em] text-ink"
              >
                {normalizeRoomCode(personalRoomCode)}
              </span>
            </button>
            <button
              tabIndex={0}
              type="button"
              onClick={() => void copyPersonalCode()}
              aria-label={t.lobby.copyCode}
              title={copiedCode ? t.lobby.codeCopied : t.lobby.copyCode}
              className={cn(
                focusRing,
                'grid size-11 shrink-0 place-items-center rounded-md border border-edge bg-panel/70 text-ink3 transition hover:text-ink motion-reduce:transition-none',
              )}
            >
              {copiedCode ? (
                <CheckIcon aria-hidden="true" className="h-3.5 w-3.5 text-good" />
              ) : (
                <CopyIcon aria-hidden="true" className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </PageStack>
      ) : (
        <PageStack tight>
          <label htmlFor={roomInputId} className="text-sm font-medium text-ink2">
            {t.shareRoom.roomCode}
          </label>
          <input
            id={roomInputId}
            minLength={4}
            value={joinCode}
            onChange={(e) => setJoinCode(normalizeRoomCode(e.target.value))}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
              e.preventDefault();
              submitJoin();
            }}
            placeholder={t.lobby.roomCodePlaceholder}
            aria-label={t.shareRoom.roomCode}
            inputMode="text"
            autoCapitalize="characters"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
            dir="ltr"
            className="min-h-14 min-w-0 w-full rounded-md border border-edge bg-panel text-center font-mono text-xl font-semibold uppercase tracking-[0.3em] text-ink shadow-sm outline-none transition placeholder:text-ink3 focus:border-[var(--eg-brand)] focus:ring-4 focus:ring-[var(--eg-brand-line)] motion-reduce:transition-none"
          />
          <div className="flex flex-wrap gap-2">
            <TouchButton
              variant="primary"
              size="lg"
              className="flex-1"
              busy={busy}
              disabled={!joinReady}
              onClick={() => void joinRoom(false)}
            >
              {busy ? t.lobby.joining : t.lobby.joinRoom}
            </TouchButton>
            <TouchButton
              variant="ghost"
              size="lg"
              icon={<EyeIcon aria-hidden="true" className="h-4 w-4" />}
              disabled={!joinReady || busy}
              onClick={() => void joinRoom(true)}
            >
              {t.room.watchInstead}
            </TouchButton>
          </div>
          <p className="px-0.5 text-[0.65rem] leading-snug text-ink3">{t.lobby.spectatorNote}</p>
        </PageStack>
      )}

      {!configuredServer ? (
        <p className="text-center text-[length:var(--fs-2xs)] font-medium text-ink3">
          {t.lobby.lanHint}
        </p>
      ) : null}

      {connecting ? (
        <button
          tabIndex={0}
          type="button"
          onClick={disconnect}
          className={cn(
            focusRing,
            'mx-auto inline-flex min-h-11 items-center gap-2 rounded-lg px-4 text-sm font-bold text-ink3 transition hover:text-ink motion-reduce:transition-none',
          )}
        >
          <Loader2Icon
            aria-hidden="true"
            className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none"
          />{' '}
          {t.lobby.cancel}
        </button>
      ) : null}
    </PageStack>
  );
}

function SegTab({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      tabIndex={0}
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        focusRing,
        'min-h-11 touch-manipulation rounded-md px-1 text-sm font-semibold transition-colors motion-reduce:transition-none',
        active ? 'bg-panel text-ink shadow-sm' : 'text-ink3 hover:text-ink',
      )}
    >
      {children}
    </button>
  );
}
