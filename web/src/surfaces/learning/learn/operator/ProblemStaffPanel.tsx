import { createAnimationFrameScheduler } from '@/lib/performance/animationFrameScheduler';
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type SyntheticEvent,
} from 'react';
import { createPortal } from 'react-dom';
import {
  BadgeCheckIcon,
  CopyIcon,
  EyeIcon,
  EyeOffIcon,
  ExternalLinkIcon,
  LockIcon,
  LockOpenIcon,
  ShieldCheckIcon,
  StarIcon,
} from 'lucide-react';
import { canonicalItemId } from '@/lib/content/itemAliases';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { getAdminUrl } from '@/lib/adminUrl';
import { copyText } from '@/platform/clipboard';
import {
  MEMORY_ROOM_STATUS_LABEL,
  validateMemoryRoomReason,
  type MemoryRoomPublishStatus,
} from '@/lib/memory/memoryRoomPublishStatus';
import { memoryRoomOverride } from '@/lib/memory/memoryRoomOverrides';
import { useMemoryRoomOverlayVersion } from '@/lib/memory/memoryRoomOverlayStore';
import {
  applyMemoryRoomOverrides,
  rawProblemMemoryRoomsFromPublicArt,
  resolveEntitledProblemMemoryRoom,
} from '@/surfaces/learning/learn/memory-room/entitledProblemMemoryRooms';
import { formatOperatorTime } from './OperatorContentInfoButton';
import type { OperatorAccess } from './useOperatorAccess';
import {
  readProblemVerification,
  readStaffProblemAccess,
  readStaffRoomStates,
  saveProblemVerification,
  saveStaffProblemAccess,
  setStaffDefaultRoom,
  setStaffRoomStatus,
  type ProblemStaffTarget,
  type ProblemVerificationRecord,
  type StaffProblemAccess,
  type StaffRoomState,
} from './problemStaffApi';
import './operator-content-info.css';
import './problem-staff-panel.css';

type Load<T> =
  { state: 'idle' | 'loading' } | { state: 'ready'; value: T } | { state: 'error'; error: string };

const errorText = (failure: unknown, fallback: string) =>
  failure instanceof Error && failure.message ? failure.message : fallback;

/**
 * React sends portal events up the component tree, so a click or arrow key in
 * the panel would otherwise reach a canvas node's wrapper (select it, move it).
 * Escape is unaffected: the panel closes from a document capture listener.
 */
const keepInPanel = (event: SyntheticEvent) => event.stopPropagation();

function useAnchoredPanel(open: boolean, close: () => void) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<CSSProperties>({ visibility: 'hidden' });
  useEffect(() => {
    if (!open) return;
    const reposition = () => {
      const anchor = buttonRef.current?.getBoundingClientRect();
      const panel = panelRef.current;
      if (!anchor || !panel) return;
      const left = Math.max(
        8,
        Math.min(anchor.right - panel.offsetWidth, window.innerWidth - panel.offsetWidth - 8),
      );
      const below = anchor.bottom + 6;
      const top =
        below + panel.offsetHeight < window.innerHeight - 8
          ? below
          : Math.max(8, anchor.top - panel.offsetHeight - 6);
      setPosition((prev) =>
        prev.left === left && prev.top === top && prev.visibility === 'visible'
          ? prev
          : { left, top, visibility: 'visible' },
      );
    };
    const initialFrame = requestAnimationFrame(() => {
      reposition();
      panelRef.current?.focus();
    });
    const scheduler = createAnimationFrameScheduler(reposition);
    const dismiss = (event: PointerEvent) => {
      const target = event.target as Node;
      if (panelRef.current?.contains(target) || buttonRef.current?.contains(target)) return;
      close();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      close();
      buttonRef.current?.focus();
    };
    const observer = new ResizeObserver(scheduler.schedule);
    if (panelRef.current) observer.observe(panelRef.current);
    document.addEventListener('pointerdown', dismiss, true);
    document.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('resize', scheduler.schedule, { passive: true });
    window.addEventListener('scroll', scheduler.schedule, { capture: true, passive: true });
    return () => {
      cancelAnimationFrame(initialFrame);
      scheduler.cancel();
      observer.disconnect();
      document.removeEventListener('pointerdown', dismiss, true);
      document.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('resize', scheduler.schedule);
      window.removeEventListener('scroll', scheduler.schedule, true);
    };
  }, [open, close]);
  return { buttonRef, panelRef, position, setPosition };
}

export function ProblemStaffPanel({
  target,
  access,
  className = '',
}: Readonly<{ target: ProblemStaffTarget; access: OperatorAccess; className?: string }>) {
  const runtime = useAppRuntime();
  const { itemId, title, pluginId, courseId } = target;
  // Verification belongs to the problem, so a legacy alias id reads the same record.
  const verificationKey = canonicalItemId(itemId);
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const { buttonRef, panelRef, position, setPosition } = useAnchoredPanel(open, close);

  // Two inputs on purpose: the review note is stored on the verification record,
  // the reason travels only with a room or access change into the audit log.
  const [reviewNote, setReviewNote] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');
  const [copied, setCopied] = useState(false);
  const [verification, setVerification] = useState<Load<ProblemVerificationRecord>>({
    state: 'idle',
  });
  const [rooms, setRooms] = useState<Load<ReadonlyMap<string, StaffRoomState>>>({ state: 'idle' });
  const [contentAccess, setContentAccess] = useState<Load<StaffProblemAccess | null>>({
    state: 'idle',
  });

  // Re-render when the public override mirror lands; room status reads it live.
  const overlays = useMemoryRoomOverlayVersion();
  const allRooms = useMemo(
    () => rawProblemMemoryRoomsFromPublicArt({ itemId, label: title, pluginId, courseId }),
    [itemId, title, pluginId, courseId],
  );
  // The room a learner with no choice of their own opens, by the learner's own
  // rules (hidden rooms dropped, a single pin, else the art default, else the
  // first room). A staff read refreshes the mirror these rules consult.
  const learnerDefaultId = useMemo(() => {
    void overlays;
    const offered = applyMemoryRoomOverrides(itemId, allRooms, runtime);
    return resolveEntitledProblemMemoryRoom(offered, undefined)?.id ?? null;
  }, [allRooms, itemId, overlays, runtime]);

  // Bumped when the page moves to another problem, so a response for the old
  // one (a read, or a write's follow-up read) can never land in this panel.
  const epoch = useRef(0);
  const loadSeq = useRef(0);
  useEffect(() => {
    epoch.current += 1;
    setOpen(false);
    setReviewNote('');
    setReason('');
    setBusy(null);
    setActionError('');
    setVerification({ state: 'idle' });
    setRooms({ state: 'idle' });
    setContentAccess({ state: 'idle' });
  }, [itemId]);

  const load = useCallback(() => {
    const seq = ++loadSeq.current;
    const at = epoch.current;
    const live = () => loadSeq.current === seq && epoch.current === at;
    setVerification({ state: 'loading' });
    void readProblemVerification(verificationKey).then(
      (value) => {
        if (!live()) return;
        setVerification({ state: 'ready', value });
        setReviewNote((current) => current || value.note);
      },
      (failure: unknown) => {
        if (!live()) return;
        setVerification({
          state: 'error',
          error: errorText(failure, 'Verification is unavailable.'),
        });
      },
    );
    if (allRooms.length > 0) {
      setRooms({ state: 'loading' });
      void readStaffRoomStates(itemId, runtime).then(
        (value) => {
          if (live()) setRooms({ state: 'ready', value });
        },
        (failure: unknown) => {
          if (!live()) return;
          setRooms({ state: 'error', error: errorText(failure, 'Room states are unavailable.') });
        },
      );
    }
    if (access.isOwner) {
      setContentAccess({ state: 'loading' });
      void readStaffProblemAccess(itemId, pluginId).then(
        (value) => {
          if (live()) setContentAccess({ state: 'ready', value });
        },
        (failure: unknown) => {
          if (!live()) return;
          setContentAccess({ state: 'error', error: errorText(failure, 'Access is unavailable.') });
        },
      );
    }
  }, [access.isOwner, allRooms.length, itemId, pluginId, runtime, verificationKey]);

  const toggle = () => {
    if (open) {
      setOpen(false);
      return;
    }
    setPosition({ visibility: 'hidden' });
    setActionError('');
    setOpen(true);
    load();
  };

  /** Run one write; its result is applied only while the panel still shows that problem. */
  const run = (key: string, action: () => Promise<() => void>) => {
    if (busy) return;
    const at = epoch.current;
    setBusy(key);
    setActionError('');
    void action().then(
      (apply) => {
        if (epoch.current !== at) return;
        setBusy(null);
        apply();
      },
      (failure: unknown) => {
        if (epoch.current !== at) return;
        setBusy(null);
        setActionError(errorText(failure, 'The change could not be saved.'));
        // A 409 means someone else saved first; re-read so the next try sends their version.
        load();
      },
    );
  };

  const reasonError = validateMemoryRoomReason(reason);
  const record = verification.state === 'ready' ? verification.value : null;

  const verify = (verified: boolean) =>
    run(verified ? 'verify' : 'unverify', async () => {
      if (!record) return () => undefined;
      const value = await saveProblemVerification(
        verificationKey,
        {
          verified,
          note: reviewNote.trim(),
          expectedVersion: record.version,
        },
        runtime,
      );
      return () => setVerification({ state: 'ready', value });
    });

  const roomStates = rooms.state === 'ready' ? rooms.value : null;
  const changeRoomStatus = (roomId: string, publishStatus: MemoryRoomPublishStatus) =>
    run(`room:${roomId}`, async () => {
      const current = roomStates?.get(roomId);
      const value = await setStaffRoomStatus(itemId, roomId, {
        publishStatus,
        reason: reason.trim(),
        expectedVersion: current?.version ?? 0,
        statusNote: current?.statusNote ?? null,
      });
      return () => setRooms({ state: 'ready', value });
    });
  const makeDefault = (roomId: string) =>
    run(`default:${roomId}`, async () => {
      const value = await setStaffDefaultRoom(itemId, roomId, {
        reason: reason.trim(),
        expectedVersion: roomStates?.get(roomId)?.version ?? 0,
      });
      return () => setRooms({ state: 'ready', value });
    });

  const problemAccess = contentAccess.state === 'ready' ? contentAccess.value : null;
  const setPro = (isPro: boolean) =>
    run('access', async () => {
      if (!problemAccess) return () => undefined;
      await saveStaffProblemAccess(problemAccess.problemId, isPro, reason.trim());
      const value = await readStaffProblemAccess(itemId, pluginId);
      return () => setContentAccess({ state: 'ready', value });
    });

  const copiedTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(copiedTimer.current), []);
  const copyId = () => {
    void copyText(itemId).then((ok) => {
      if (!ok) return;
      setCopied(true);
      window.clearTimeout(copiedTimer.current);
      copiedTimer.current = window.setTimeout(() => setCopied(false), 1500);
    });
  };

  const verifiedAt = formatOperatorTime(record?.verifiedAt);
  const canWrite = access.canManage && !busy;

  return (
    <>
      <button
        tabIndex={0}
        ref={buttonRef}
        type="button"
        className={`operator-content-info__button problem-staff__trigger ${className}`.trim()}
        aria-label={`Staff controls for ${title}`}
        title="Staff controls"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-haspopup="dialog"
        onClick={toggle}
      >
        <ShieldCheckIcon aria-hidden="true" />
      </button>
      {open && typeof document !== 'undefined'
        ? createPortal(
            <div
              ref={panelRef}
              id={panelId}
              tabIndex={-1}
              role="dialog"
              aria-label={`Staff controls for ${title}`}
              className="operator-content-info__panel problem-staff"
              style={position}
              onClick={keepInPanel}
              onDoubleClick={keepInPanel}
              onPointerDown={keepInPanel}
              onMouseDown={keepInPanel}
              onKeyDown={keepInPanel}
              onContextMenu={keepInPanel}
            >
              <header className="problem-staff__header">
                <ShieldCheckIcon aria-hidden="true" />
                <div>
                  <strong>Staff controls</strong>
                  <span>Only LinearBits staff see this. Every change is audited.</span>
                </div>
              </header>

              <section className="problem-staff__section" aria-label="Verification">
                <h3>Verification</h3>
                {verification.state === 'loading' ? <p role="status">Loading…</p> : null}
                {verification.state === 'error' ? <p role="alert">{verification.error}</p> : null}
                {record ? (
                  <>
                    <p className="problem-staff__status" data-verified={record.verified}>
                      <BadgeCheckIcon aria-hidden="true" />
                      {record.verified
                        ? `Verified${verifiedAt ? ` ${verifiedAt}` : ''}${record.verifiedBy ? ` by ${record.verifiedBy}` : ''}`
                        : 'Not verified'}
                    </p>
                    {record.note ? <p className="problem-staff__muted">“{record.note}”</p> : null}
                    {access.canManage ? (
                      <label className="problem-staff__field">
                        <span>Review note (optional)</span>
                        <input
                          value={reviewNote}
                          maxLength={500}
                          onChange={(event) => setReviewNote(event.target.value)}
                          placeholder="What did you check?"
                        />
                      </label>
                    ) : null}
                    {access.canManage ? (
                      <div className="problem-staff__actions">
                        <button
                          tabIndex={!canWrite ? -1 : 0}
                          type="button"
                          disabled={!canWrite}
                          onClick={() => verify(true)}
                        >
                          {busy === 'verify'
                            ? 'Saving…'
                            : record.verified
                              ? 'Re-verify'
                              : 'Mark verified'}
                        </button>
                        {record.verified ? (
                          <button
                            tabIndex={!canWrite ? -1 : 0}
                            type="button"
                            disabled={!canWrite}
                            onClick={() => verify(false)}
                          >
                            {busy === 'unverify' ? 'Saving…' : 'Remove verification'}
                          </button>
                        ) : null}
                      </div>
                    ) : null}
                  </>
                ) : null}
              </section>

              {access.canManage && (allRooms.length > 0 || access.isOwner) ? (
                <label className="problem-staff__field problem-staff__field--reason">
                  <span>Reason for room and access changes</span>
                  <input
                    value={reason}
                    maxLength={500}
                    onChange={(event) => setReason(event.target.value)}
                    placeholder="Why publish, unpublish, or change access?"
                  />
                  <small>Required, 3–500 characters. Recorded in the audit log.</small>
                </label>
              ) : null}

              {allRooms.length > 0 ? (
                <section className="problem-staff__section" aria-label="Memory rooms">
                  <h3>Memory rooms</h3>
                  {rooms.state === 'loading' ? <p role="status">Loading…</p> : null}
                  {rooms.state === 'error' ? <p role="alert">{rooms.error}</p> : null}
                  <ul className="problem-staff__rooms">
                    {allRooms.map((room) => {
                      const state = roomStates?.get(room.id);
                      const status: MemoryRoomPublishStatus =
                        state?.publishStatus ??
                        memoryRoomOverride(itemId, room.id, runtime)?.publishStatus ??
                        'published';
                      const isDefault = status === 'published' && learnerDefaultId === room.id;
                      const published = status === 'published';
                      return (
                        <li key={room.id} data-status={status}>
                          <span className="problem-staff__room-name">
                            {room.name}
                            {room.variant ? <em> · {room.variant}</em> : null}
                          </span>
                          <span className="problem-staff__chip" data-status={status}>
                            {MEMORY_ROOM_STATUS_LABEL[status]}
                          </span>
                          {isDefault ? (
                            <span className="problem-staff__chip" data-default="true">
                              <StarIcon aria-hidden="true" /> Default
                            </span>
                          ) : null}
                          {access.canManage && roomStates ? (
                            <span className="problem-staff__room-actions">
                              {published && !isDefault ? (
                                <button
                                  tabIndex={0}
                                  type="button"
                                  title={reasonError || 'Make this the platform default'}
                                  aria-label={`Make ${room.name} the platform default`}
                                  disabled={!canWrite || Boolean(reasonError)}
                                  onClick={() => makeDefault(room.id)}
                                >
                                  <StarIcon aria-hidden="true" />
                                </button>
                              ) : null}
                              <button
                                tabIndex={0}
                                type="button"
                                title={reasonError || (published ? 'Unpublish' : 'Publish')}
                                aria-label={`${published ? 'Unpublish' : 'Publish'} ${room.name}`}
                                disabled={!canWrite || Boolean(reasonError)}
                                onClick={() =>
                                  changeRoomStatus(room.id, published ? 'unpublished' : 'published')
                                }
                              >
                                {published ? (
                                  <EyeOffIcon aria-hidden="true" />
                                ) : (
                                  <EyeIcon aria-hidden="true" />
                                )}
                              </button>
                            </span>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ) : null}

              {access.isOwner ? (
                <section className="problem-staff__section" aria-label="Access">
                  <h3>Access</h3>
                  {contentAccess.state === 'loading' ? <p role="status">Loading…</p> : null}
                  {contentAccess.state === 'error' ? (
                    <p role="alert">{contentAccess.error}</p>
                  ) : null}
                  {contentAccess.state === 'ready' && !problemAccess ? (
                    <p className="problem-staff__muted">Not in the content-access catalog.</p>
                  ) : null}
                  {problemAccess ? (
                    <>
                      <p className="problem-staff__status" data-pro={problemAccess.effectivePro}>
                        {problemAccess.effectivePro ? (
                          <LockIcon aria-hidden="true" />
                        ) : (
                          <LockOpenIcon aria-hidden="true" />
                        )}
                        {problemAccess.effectivePro
                          ? 'Pro for free accounts'
                          : 'Free for every signed-in account'}
                      </p>
                      {problemAccess.inheritedFrom.length > 0 ? (
                        <p className="problem-staff__muted">
                          Course paywall: {problemAccess.inheritedFrom.join(', ')}
                        </p>
                      ) : null}
                      {problemAccess.foreignRequirement ? (
                        <p className="problem-staff__muted">
                          Sold separately; edit it in Billing Catalog → Paywalls.
                        </p>
                      ) : (
                        <div className="problem-staff__actions">
                          <button
                            tabIndex={0}
                            type="button"
                            title={reasonError || undefined}
                            disabled={!canWrite || Boolean(reasonError)}
                            onClick={() => setPro(!problemAccess.isPro)}
                          >
                            {busy === 'access'
                              ? 'Saving…'
                              : problemAccess.isPro
                                ? 'Make problem free'
                                : 'Make problem Pro'}
                          </button>
                        </div>
                      )}
                    </>
                  ) : null}
                </section>
              ) : null}

              {actionError ? (
                <p className="problem-staff__error" role="alert">
                  {actionError}
                </p>
              ) : null}

              <footer className="problem-staff__footer">
                <button tabIndex={0} type="button" onClick={copyId} title="Copy problem ID">
                  <CopyIcon aria-hidden="true" />
                  <code>{itemId}</code>
                  {copied ? <span role="status">Copied</span> : null}
                </button>
                <a href={getAdminUrl('content')} target="_blank" rel="noreferrer">
                  Content Studio <ExternalLinkIcon aria-hidden="true" />
                </a>
              </footer>
            </div>,
            // A modal room dialog sits in the top layer; a body portal would land under it.
            buttonRef.current?.closest('[data-memory-room-dialog-shell], .mroom-immersive') ??
              document.body,
          )
        : null}
    </>
  );
}
