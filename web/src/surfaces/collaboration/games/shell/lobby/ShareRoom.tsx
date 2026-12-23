import { useMemo } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { CheckIcon, CopyIcon, LinkIcon as LinkIcon } from 'lucide-react';
import { getArcadeStrings, type GameLocale } from '../locale';
import { useGamesNav } from '../../lib/navigation/GamesNav';
import { TouchButton } from '../ui/gamesUi';
import { COPY_FEEDBACK_MS } from '@/lib/utils/copyFeedback';
import { writeClipboardText } from '@/platform/clipboard';
import { useCopiedFlag } from './useCopiedFlag';

/** The pairing card: big room code, a QR to scan, and a copy-link button. */
export function ShareRoom({
  room,
  hint,
  locale,
}: {
  room: string;
  hint: string | undefined;
  locale: GameLocale;
}) {
  const t = useMemo(() => getArcadeStrings(locale), [locale]);
  const url = useGamesNav().roomUrl(room);
  const [copied, markCopied] = useCopiedFlag(COPY_FEEDBACK_MS);

  const copy = async () => {
    try {
      await writeClipboardText(url);
      markCopied();
    } catch {
      /* clipboard may be blocked; the code + QR still work */
    }
  };

  return (
    <div className="flex flex-col items-center gap-4 overflow-hidden rounded-[1.75rem] border border-edge bg-panel/75 p-5 shadow-[0_18px_58px_rgba(15,23,42,0.1)] backdrop-blur">
      <div className="text-center">
        <p className="text-xs font-black uppercase tracking-[0.18em] text-[var(--eg-brand-ink)]">
          {t.shareRoom.roomCode}
        </p>
        <p dir="ltr" className="mt-1 font-mono text-4xl font-black tracking-[0.3em] text-ink">
          {room}
        </p>
      </div>
      <div className="rounded-[1.35rem] border border-edge bg-white p-3 shadow-[0_18px_48px_rgba(15,23,42,0.12)]">
        <QRCodeSVG
          value={url}
          size={148}
          level="M"
          title={t.shareRoom.qrTitle(room)}
          bgColor="#ffffff"
          fgColor="#0f172a"
        />
      </div>
      {hint ? (
        <p className="max-w-xs text-center text-xs font-medium leading-relaxed text-ink3">{hint}</p>
      ) : null}
      <TouchButton
        variant="ghost"
        size="md"
        icon={
          copied ? (
            <CheckIcon aria-hidden="true" className="h-4 w-4 text-good" />
          ) : (
            <CopyIcon aria-hidden="true" className="h-4 w-4" />
          )
        }
        aria-live="polite"
        onClick={() => void copy()}
      >
        {copied ? t.shareRoom.linkCopied : t.shareRoom.copyLink}
      </TouchButton>
      <p
        dir="ltr"
        className="flex items-center gap-1.5 break-all rounded-2xl bg-panelup px-3 py-2 text-center text-[length:var(--fs-tight)] font-medium text-ink3"
      >
        <LinkIcon aria-hidden="true" className="h-3 w-3 shrink-0" />
        {url}
      </p>
    </div>
  );
}
