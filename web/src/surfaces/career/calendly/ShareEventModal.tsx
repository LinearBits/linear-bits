import { rovingKeyDown } from '@/lib/utils/rovingFocus';
import { useId, useRef, useState } from 'react';
import {
  CheckIcon,
  Code2Icon,
  CopyIcon,
  DownloadIcon,
  ExternalLinkIcon,
  Link2Icon,
  MailIcon,
  QrCodeIcon,
  Share2Icon,
  SlidersIcon,
  XIcon,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useKeyedCopyFeedback } from '@/hooks/useCopyFeedback';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { Button } from '@/components/shared/formControls';
import type { CalendlyEventType } from '@/platform';
import { publicBookingUrl, CALENDLY_COPY_FEEDBACK_MS } from './calendlyUi';

type ShareTab = 'link' | 'embed' | 'qr' | 'email';

/** Escape a value for an HTML attribute or text node in a pasted snippet. */
function snippetText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function ShareEventModal({
  open,
  eventType,
  onClose,
}: {
  open: boolean;
  eventType: CalendlyEventType | null;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<ShareTab>('link');
  const [prefillName, setPrefillName] = useState('');
  const [prefillEmail, setPrefillEmail] = useState('');
  const [embedTheme, setEmbedTheme] = useState<'auto' | 'dark' | 'light'>('auto');
  const [embedHeight, setEmbedHeight] = useState('720');
  const [showOptions, setShowOptions] = useState(false);
  const titleId = useId();
  const fieldId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const { copiedKey, copy } = useKeyedCopyFeedback<string>(CALENDLY_COPY_FEEDBACK_MS);

  useFocusTrap(open && Boolean(eventType), panelRef, { onEscape: onClose });

  if (!open || !eventType) return null;

  // Build the effective booking URL with optional query parameters.
  const baseBookingUrl = publicBookingUrl(eventType.publicToken);
  const appendParams = (base: string, params: Record<string, string>) => {
    try {
      const isRelative = !base.startsWith('http://') && !base.startsWith('https://');
      const fallbackOrigin =
        typeof window !== 'undefined' && window.location.origin && window.location.origin !== 'null'
          ? window.location.origin
          : 'http://localhost';
      const u = new URL(base, fallbackOrigin);
      for (const [key, val] of Object.entries(params)) {
        if (val.trim()) {
          u.searchParams.set(key, val.trim());
        }
      }
      if (isRelative) {
        return `${u.pathname}${u.search}${u.hash}`;
      }
      return u.toString();
    } catch {
      return base;
    }
  };

  const bookingUrl = appendParams(baseBookingUrl, {
    ...(prefillName.trim() ? { name: prefillName.trim() } : {}),
    ...(prefillEmail.trim() ? { email: prefillEmail.trim() } : {}),
  });

  const embedUrl = appendParams(baseBookingUrl, {
    ...(embedTheme !== 'auto' ? { theme: embedTheme } : {}),
  });

  // A title with a quote or angle bracket broke out of the attribute it was
  // pasted into, leaving the owner's site with a malformed embed.
  const snippetTitle = snippetText(eventType.title);
  const iframeCode = `<iframe\n  src="${snippetText(embedUrl)}"\n  width="100%"\n  height="${embedHeight}"\n  frameborder="0"\n  title="Book ${snippetTitle}"\n></iframe>`;
  const badgeCode = `<a href="${snippetText(bookingUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-flex;align-items:center;padding:10px 18px;background:${snippetText(eventType.color || '#6366f1')};color:#fff;border-radius:8px;font-weight:600;text-decoration:none;">Book ${snippetTitle} &rarr;</a>`;

  const emailMessage = `Hi,

I'd like to invite you to schedule our ${eventType.durationMinutes}-minute ${eventType.title} session.

Please pick a time that works best for you here:
${bookingUrl}

Looking forward to connecting!`;

  const downloadQrSvg = () => {
    const svgEl = document.getElementById('booking-qr-code-svg');
    if (!svgEl) return;
    const serializer = new XMLSerializer();
    const source = serializer.serializeToString(svgEl);
    const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${eventType.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-qr.svg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    // Same-task revocation cancels the download in Firefox and Safari.
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-sm transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Surface */}
      <div
        ref={panelRef}
        className="relative flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-edge bg-panel shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b border-edge px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span
              className="grid size-8 shrink-0 place-items-center rounded-lg shadow-sm"
              style={{
                backgroundColor: eventType.color
                  ? `color-mix(in srgb, ${eventType.color} 20%, transparent)`
                  : 'var(--accentbg)',
                color: eventType.color ?? 'var(--accent)',
              }}
            >
              <Share2Icon className="h-4 w-4" />
            </span>
            <div>
              <h2 id={titleId} className="text-sm font-semibold text-ink sm:text-base">
                Share {eventType.title}
              </h2>
              <p className="text-xs text-ink3">
                {eventType.durationMinutes} min · Share direct booking link, embed widget, QR code,
                or email invite.
              </p>
            </div>
          </div>
          <button
            tabIndex={0}
            type="button"
            onClick={onClose}
            aria-label="Close share modal"
            className="rounded-lg p-1.5 text-ink3 transition hover:bg-panel2 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <XIcon className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div
          role="tablist"
          aria-label="Share options"
          onKeyDown={(event) => rovingKeyDown(event, '[role="tab"]', { orientation: 'horizontal' })}
          className="flex shrink-0 border-b border-edge bg-bg px-5 sm:px-6"
        >
          <button
            tabIndex={tab === 'link' ? 0 : -1}
            type="button"
            role="tab"
            aria-selected={tab === 'link'}
            onClick={() => setTab('link')}
            className={`flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-medium transition ${
              tab === 'link'
                ? 'border-accent text-ink font-semibold'
                : 'border-transparent text-ink3 hover:text-ink'
            }`}
          >
            <Link2Icon className="h-3.5 w-3.5" /> Direct link
          </button>
          <button
            tabIndex={tab === 'email' ? 0 : -1}
            type="button"
            role="tab"
            aria-selected={tab === 'email'}
            onClick={() => setTab('email')}
            className={`flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-medium transition ${
              tab === 'email'
                ? 'border-accent text-ink font-semibold'
                : 'border-transparent text-ink3 hover:text-ink'
            }`}
          >
            <MailIcon className="h-3.5 w-3.5" /> Email invite
          </button>
          <button
            tabIndex={tab === 'embed' ? 0 : -1}
            type="button"
            role="tab"
            aria-selected={tab === 'embed'}
            onClick={() => setTab('embed')}
            className={`flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-medium transition ${
              tab === 'embed'
                ? 'border-accent text-ink font-semibold'
                : 'border-transparent text-ink3 hover:text-ink'
            }`}
          >
            <Code2Icon className="h-3.5 w-3.5" /> Website embed
          </button>
          <button
            tabIndex={tab === 'qr' ? 0 : -1}
            type="button"
            role="tab"
            aria-selected={tab === 'qr'}
            onClick={() => setTab('qr')}
            className={`flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-medium transition ${
              tab === 'qr'
                ? 'border-accent text-ink font-semibold'
                : 'border-transparent text-ink3 hover:text-ink'
            }`}
          >
            <QrCodeIcon className="h-3.5 w-3.5" /> QR Code
          </button>
        </div>

        {/* Tab Content */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6">
          {tab === 'link' && (
            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between pb-1">
                  <label htmlFor={`${fieldId}-url`} className="text-xs font-medium text-ink2">
                    Public Booking URL
                  </label>
                  <button
                    tabIndex={0}
                    type="button"
                    onClick={() => setShowOptions((v) => !v)}
                    className="inline-flex items-center gap-1 text-[length:var(--fs-tight)] font-medium text-accent hover:underline"
                  >
                    <SlidersIcon className="h-3 w-3" />
                    {showOptions ? 'Hide prefill options' : 'Add prefill info'}
                  </button>
                </div>
                <div className="mt-1 flex items-center gap-2">
                  <input
                    id={`${fieldId}-url`}
                    type="text"
                    readOnly
                    value={bookingUrl}
                    className="flex-1 rounded-theme border border-edge bg-bg px-3 py-2 font-mono text-xs text-ink outline-none select-all"
                  />
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => void copy('direct-link', bookingUrl)}
                    className="shrink-0 gap-1.5"
                  >
                    {copiedKey === 'direct-link' ? (
                      <>
                        <CheckIcon className="h-3.5 w-3.5" /> Copied
                      </>
                    ) : (
                      <>
                        <CopyIcon className="h-3.5 w-3.5" /> Copy link
                      </>
                    )}
                  </Button>
                </div>
              </div>

              {/* Optional Prefill Parameters */}
              {showOptions && (
                <div className="rounded-lg border border-edge bg-panel2 p-3.5 space-y-3 animate-in fade-in slide-in-from-top-1 duration-150">
                  <div className="text-xs font-semibold text-ink">Prefill Guest Information</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label
                        htmlFor={`${fieldId}-name`}
                        className="block text-[length:var(--fs-tight)] font-medium text-ink3 mb-1"
                      >
                        Candidate / Guest Name
                      </label>
                      <input
                        id={`${fieldId}-name`}
                        type="text"
                        value={prefillName}
                        onChange={(e) => setPrefillName(e.target.value)}
                        placeholder="e.g. Alex Chen"
                        className="w-full rounded border border-edge bg-bg px-2.5 py-1.5 text-xs text-ink outline-none focus:border-accent"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`${fieldId}-email`}
                        className="block text-[length:var(--fs-tight)] font-medium text-ink3 mb-1"
                      >
                        Candidate Email
                      </label>
                      <input
                        id={`${fieldId}-email`}
                        type="email"
                        value={prefillEmail}
                        onChange={(e) => setPrefillEmail(e.target.value)}
                        placeholder="e.g. alex@example.com"
                        className="w-full rounded border border-edge bg-bg px-2.5 py-1.5 text-xs text-ink outline-none focus:border-accent"
                      />
                    </div>
                  </div>
                  <p className="text-[length:var(--fs-2xs)] text-ink3">
                    Prefills the booking form so the candidate won&apos;t have to retype their
                    details.
                  </p>
                </div>
              )}

              <div className="rounded-lg border border-edge bg-bg p-3.5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-semibold text-ink">Test Your Booking Page</p>
                    <p className="text-[0.6875rem] text-ink3">
                      View exactly what candidates or guests will see before sending.
                    </p>
                  </div>
                  <Button variant="ghost" size="sm" asChild>
                    <a href={bookingUrl} target="_blank" rel="noreferrer" className="gap-1.5">
                      <ExternalLinkIcon className="h-3.5 w-3.5" /> Open preview
                    </a>
                  </Button>
                </div>
              </div>
            </div>
          )}

          {tab === 'email' && (
            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between pb-1.5">
                  <label className="text-xs font-medium text-ink2">
                    Ready-to-Send Email Template
                  </label>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => void copy('email-text', emailMessage)}
                    className="gap-1.5 text-xs"
                  >
                    {copiedKey === 'email-text' ? (
                      <>
                        <CheckIcon className="h-3.5 w-3.5 text-good" /> Copied message
                      </>
                    ) : (
                      <>
                        <CopyIcon className="h-3.5 w-3.5" /> Copy message
                      </>
                    )}
                  </Button>
                </div>
                <div className="relative rounded-theme border border-edge bg-bg p-3.5 font-sans text-xs text-ink leading-relaxed">
                  <pre className="font-sans whitespace-pre-wrap select-all">{emailMessage}</pre>
                </div>
              </div>
              <p className="text-[length:var(--fs-tight)] text-ink3">
                Paste directly into Gmail, Outlook, LinkedIn InMail, or Slack to invite candidates
                in one click.
              </p>
            </div>
          )}

          {tab === 'embed' && (
            <div className="space-y-4">
              {/* Embed Customizer Controls */}
              <div className="flex flex-wrap items-center gap-3 rounded-lg border border-edge bg-panel2 p-3 text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-ink3 text-[length:var(--fs-tight)]">
                    Theme:
                  </span>
                  <select
                    aria-label="Embed theme"
                    value={embedTheme}
                    onChange={(e) => setEmbedTheme(e.target.value as 'auto' | 'dark' | 'light')}
                    className="rounded border border-edge bg-bg px-2 py-1 text-xs text-ink outline-none"
                  >
                    <option value="auto">Auto (Match device)</option>
                    <option value="dark">Dark mode</option>
                    <option value="light">Light mode</option>
                  </select>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-medium text-ink3 text-[length:var(--fs-tight)]">
                    Height:
                  </span>
                  <select
                    aria-label="Embed height"
                    value={embedHeight}
                    onChange={(e) => setEmbedHeight(e.target.value)}
                    className="rounded border border-edge bg-bg px-2 py-1 text-xs text-ink outline-none"
                  >
                    <option value="640">640px (Compact)</option>
                    <option value="720">720px (Standard)</option>
                    <option value="840">840px (Spacious)</option>
                  </select>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-ink2">Responsive Iframe Widget</label>
                  <Button
                    variant="quiet"
                    size="sm"
                    onClick={() => void copy('iframe-code', iframeCode)}
                    className="gap-1 text-xs"
                  >
                    {copiedKey === 'iframe-code' ? (
                      <>
                        <CheckIcon className="h-3 w-3 text-good" /> Copied
                      </>
                    ) : (
                      <>
                        <CopyIcon className="h-3 w-3" /> Copy snippet
                      </>
                    )}
                  </Button>
                </div>
                <pre className="mt-1 overflow-x-auto rounded-theme border border-edge bg-bg p-3 font-mono text-xs text-ink2">
                  {iframeCode}
                </pre>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-ink2">HTML Booking Button</label>
                  <Button
                    variant="quiet"
                    size="sm"
                    onClick={() => void copy('badge-code', badgeCode)}
                    className="gap-1 text-xs"
                  >
                    {copiedKey === 'badge-code' ? (
                      <>
                        <CheckIcon className="h-3 w-3 text-good" /> Copied
                      </>
                    ) : (
                      <>
                        <CopyIcon className="h-3 w-3" /> Copy button code
                      </>
                    )}
                  </Button>
                </div>
                <pre className="mt-1 overflow-x-auto rounded-theme border border-edge bg-bg p-3 font-mono text-xs text-ink2">
                  {badgeCode}
                </pre>
              </div>
            </div>
          )}

          {tab === 'qr' && (
            <div className="flex flex-col items-center justify-center py-4 text-center">
              {/* Real, Scannable Vector QR Code */}
              <div className="rounded-xl border border-edge bg-white p-4 shadow-md inline-block">
                <QRCodeSVG
                  id="booking-qr-code-svg"
                  value={bookingUrl}
                  size={160}
                  bgColor="#ffffff"
                  fgColor="#000000"
                  level="M"
                  aria-label="Booking QR code"
                  className="rounded"
                />
              </div>

              <p className="mt-3.5 text-xs font-semibold text-ink">
                Scan with phone camera to book
              </p>
              <p className="mt-0.5 max-w-sm text-[0.6875rem] text-ink3">
                Scans directly to your public booking page. Ideal for pitch decks, hiring slides,
                and conference badges.
              </p>

              <div className="mt-4 flex items-center gap-2">
                <Button variant="primary" size="sm" onClick={downloadQrSvg} className="gap-1.5">
                  <DownloadIcon className="h-3.5 w-3.5" /> Download QR (SVG)
                </Button>
                <Button
                  variant="quiet"
                  size="sm"
                  onClick={() => void copy('qr-link', bookingUrl)}
                  className="gap-1.5"
                >
                  {copiedKey === 'qr-link' ? (
                    <>
                      <CheckIcon className="h-3.5 w-3.5 text-good" /> Copied URL
                    </>
                  ) : (
                    <>
                      <CopyIcon className="h-3.5 w-3.5" /> Copy link
                    </>
                  )}
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end border-t border-edge bg-bg px-5 py-3 sm:px-6">
          <Button variant="quiet" size="sm" onClick={onClose}>
            Done
          </Button>
        </div>
      </div>
    </div>
  );
}
