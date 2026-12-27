import { useState } from 'react';
import { Field, INPUT_CLS } from '@linearbits/design/ui/formControls';
import { ShareCopyButton } from './ShareCopyButton';
import { snippetText, withParams } from './bookingLink';

type EmbedTheme = 'auto' | 'dark' | 'light';

/** Used when the event has no color of its own. It lands on the owner's site, so it cannot be a token. */
const BUTTON_COLOR = '#6366f1';

function Snippet({
  label,
  code,
  copyLabel,
}: {
  readonly label: string;
  readonly code: string;
  readonly copyLabel: string;
}) {
  return (
    <section aria-label={label} className="flex min-w-0 flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="m-0 text-[13px] font-medium text-ink">{label}</h3>
        <ShareCopyButton text={code} label={copyLabel} />
      </div>
      <pre className="m-0 overflow-x-auto rounded-[var(--radius)] border border-edge bg-panel2 p-3 font-mono text-[12px] text-ink2">
        {code}
      </pre>
    </section>
  );
}

export function ShareEmbedTab({
  title,
  color,
  baseUrl,
  bookingUrl,
}: {
  readonly title: string;
  readonly color: string;
  readonly baseUrl: string;
  readonly bookingUrl: string;
}) {
  const [theme, setTheme] = useState<EmbedTheme>('auto');
  const [height, setHeight] = useState('720');
  const embedUrl = withParams(baseUrl, theme === 'auto' ? {} : { theme });
  // A title with a quote or angle bracket would break out of the attribute it is pasted into.
  const safeTitle = snippetText(title);
  const iframe = `<iframe\n  src="${snippetText(embedUrl)}"\n  width="100%"\n  height="${height}"\n  frameborder="0"\n  title="Book ${safeTitle}"\n></iframe>`;
  const button = `<a href="${snippetText(bookingUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-flex;align-items:center;padding:10px 18px;background:${snippetText(color || BUTTON_COLOR)};color:#fff;border-radius:8px;font-weight:600;text-decoration:none;">Book ${safeTitle} &rarr;</a>`;

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Theme">
          <select
            aria-label="Embed theme"
            value={theme}
            onChange={(event) => setTheme(event.target.value as EmbedTheme)}
            className={INPUT_CLS}
          >
            <option value="auto">Same as the visitor’s device</option>
            <option value="dark">Dark</option>
            <option value="light">Light</option>
          </select>
        </Field>
        <Field label="Height">
          <select
            aria-label="Embed height"
            value={height}
            onChange={(event) => setHeight(event.target.value)}
            className={INPUT_CLS}
          >
            <option value="640">640 px, compact</option>
            <option value="720">720 px, standard</option>
            <option value="840">840 px, roomy</option>
          </select>
        </Field>
      </div>
      <Snippet label="Booking page inside your site" code={iframe} copyLabel="Copy snippet" />
      <Snippet label="Booking button" code={button} copyLabel="Copy button code" />
    </div>
  );
}
