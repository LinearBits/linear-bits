import { DownloadIcon } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { Btn } from '@linearbits/design/ui/formControls';
import { downloadText } from '@/lib/utils/downloadBlob';
import { slugify } from '@/lib/utils/textCase';
import { ShareCopyButton } from './ShareCopyButton';

const QR_ID = 'booking-qr-code-svg';

function downloadQr(title: string): void {
  const svg = document.getElementById(QR_ID);
  if (!svg) return;
  const source = new XMLSerializer().serializeToString(svg);
  downloadText(`${slugify(title)}-qr.svg`, source, 'image/svg+xml;charset=utf-8');
}

export function ShareQrTab({
  title,
  bookingUrl,
}: {
  readonly title: string;
  readonly bookingUrl: string;
}) {
  return (
    <div className="flex flex-col items-center gap-3 py-2 text-center">
      {/* Black on white in every theme: phone cameras need the contrast. */}
      <div className="inline-block rounded-[var(--radius)] border border-edge bg-white p-4">
        <QRCodeSVG
          id={QR_ID}
          value={bookingUrl}
          size={160}
          bgColor="#ffffff"
          fgColor="#000000"
          level="M"
          aria-label="Booking QR code"
        />
      </div>
      <div>
        <p className="m-0 text-[13px] font-semibold text-ink">Scan with phone camera to book</p>
        <p className="m-0 mt-0.5 max-w-sm text-[12px] text-ink3">
          Opens your booking page. Print it on a flyer, a badge, a shop window or your last slide.
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <Btn
          variant="primary"
          icon={<DownloadIcon aria-hidden="true" className="size-3.5" />}
          onClick={() => downloadQr(title)}
        >
          Download QR (SVG)
        </Btn>
        <ShareCopyButton text={bookingUrl} label="Copy link" />
      </div>
    </div>
  );
}
