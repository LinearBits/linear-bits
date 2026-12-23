import { createAnimationFrameScheduler } from '@/lib/performance/animationFrameScheduler';
import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { InfoIcon } from 'lucide-react';
import {
  adminEmailAllowedForProfile,
  isAdminTier,
  profileCanAccessModule,
} from '@linearbits/shared/permissions';
import { useAuthOptional } from '@/platform/session/authContext';
import './operator-content-info.css';

export type OperatorInfoRow = Readonly<{
  label: string;
  value: string;
  dateTime?: string;
}>;

export type OperatorInfoDetails = Readonly<{
  rows: readonly OperatorInfoRow[];
  note?: string;
}>;

let operatorTimeFormatter: Intl.DateTimeFormat | null = null;

export function formatOperatorTime(
  value: string | null | undefined,
): OperatorInfoRow['value'] | null {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  operatorTimeFormatter ??= new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  });
  return operatorTimeFormatter.format(parsed);
}

export function OperatorContentInfoButton({
  title,
  recordKey,
  rows,
  load,
  className = '',
}: Readonly<{
  title: string;
  recordKey: string;
  rows: readonly OperatorInfoRow[];
  load?: () => Promise<OperatorInfoDetails>;
  className?: string;
}>) {
  const auth = useAuthOptional();
  const allowed =
    !auth?.loading &&
    Boolean(auth?.userId) &&
    !auth?.isAnonymous &&
    !auth?.impersonating &&
    adminEmailAllowedForProfile(auth?.profile) &&
    isAdminTier(auth?.profile) &&
    profileCanAccessModule(auth?.profile ?? null, 'content');
  const labelId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const requestId = useRef(0);
  const [open, setOpen] = useState(false);
  const [details, setDetails] = useState<OperatorInfoDetails | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [position, setPosition] = useState<CSSProperties>({ visibility: 'hidden' });

  useEffect(() => {
    requestId.current += 1;
    setOpen(false);
    setDetails(null);
    setLoading(false);
    setError(false);
  }, [recordKey, allowed, auth?.identityEpoch]);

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
      if (
        panelRef.current?.contains(event.target as Node) ||
        buttonRef.current?.contains(event.target as Node)
      )
        return;
      setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener('pointerdown', dismiss, true);
    document.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('resize', scheduler.schedule, { passive: true });
    window.addEventListener('scroll', scheduler.schedule, { capture: true, passive: true });
    return () => {
      cancelAnimationFrame(initialFrame);
      scheduler.cancel();
      document.removeEventListener('pointerdown', dismiss, true);
      document.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('resize', scheduler.schedule);
      window.removeEventListener('scroll', scheduler.schedule, true);
    };
  }, [open]);

  if (!allowed) return null;

  const onToggle = () => {
    if (open) {
      setOpen(false);
      return;
    }
    setPosition({ visibility: 'hidden' });
    setOpen(true);
    if (!load || details || loading) return;
    setLoading(true);
    setError(false);
    const currentRequest = ++requestId.current;
    void load().then(
      (result) => {
        if (requestId.current !== currentRequest) return;
        setDetails(result);
        setLoading(false);
      },
      () => {
        if (requestId.current !== currentRequest) return;
        setError(true);
        setLoading(false);
      },
    );
  };

  const visibleRows = [...rows, ...(details?.rows ?? [])];
  return (
    <>
      <button
        tabIndex={0}
        ref={buttonRef}
        type="button"
        className={`operator-content-info__button ${className}`.trim()}
        aria-label={`Information about ${title}`}
        aria-expanded={open}
        aria-controls={open ? labelId : undefined}
        aria-haspopup="dialog"
        title={`Information about ${title}`}
        onClick={onToggle}
      >
        <InfoIcon aria-hidden="true" />
      </button>
      {open && typeof document !== 'undefined'
        ? createPortal(
            <div
              ref={panelRef}
              id={labelId}
              tabIndex={-1}
              role="dialog"
              aria-label={`Information about ${title}`}
              className="operator-content-info__panel"
              style={position}
            >
              <strong className="operator-content-info__title">{title}</strong>
              <dl className="operator-content-info__rows">
                {visibleRows.map((row, index) => (
                  <div key={`${row.label}-${index}`}>
                    <dt>{row.label}</dt>
                    <dd>
                      {row.dateTime ? <time dateTime={row.dateTime}>{row.value}</time> : row.value}
                    </dd>
                  </div>
                ))}
              </dl>
              {loading ? <p role="status">Loading recorded dates…</p> : null}
              {error ? <p role="status">Recorded dates are temporarily unavailable.</p> : null}
              {details?.note ? <p className="operator-content-info__note">{details.note}</p> : null}
            </div>,
            buttonRef.current?.closest('[data-memory-room-dialog-shell], .mroom-immersive') ??
              document.body,
          )
        : null}
    </>
  );
}
