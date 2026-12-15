/**
 * HTML escaping for printable-pack markup. Lives outside planPrint so light
 * consumers (e.g. the Type-along code pack) do not drag the full print
 * pipeline — plugin loader, problem briefs — into their chunk.
 */
export function escapePlanPrintHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Quiet paper page used while a pack is preparing or when it fails. */
export function planPrintStatusDocument(options: {
  title: string;
  heading: string;
  detail: string;
  busy?: boolean;
}): string {
  const title = escapePlanPrintHtml(options.title);
  const heading = escapePlanPrintHtml(options.heading);
  const detail = escapePlanPrintHtml(options.detail);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><title>${title}</title><style>
    :root { color-scheme: light; }
    body { margin: 0; background: #e8eef5; color: #1a2332; font: 16px/1.5 "Segoe UI", system-ui, sans-serif; }
    .sheet { width: min(8.5in, calc(100% - 32px)); margin: 28px auto; padding: 42px 48px 48px; background: #fff; border-top: 4px solid #2436b0; box-shadow: 0 18px 50px rgba(23, 32, 51, .1); }
    .eyebrow { margin: 0; color: #5c6b82; font-size: 11px; font-weight: 750; letter-spacing: .08em; text-transform: uppercase; }
    h1 { margin: 10px 0 0; font-family: "Iowan Old Style", Palatino, Georgia, serif; font-size: 28px; font-weight: 600; letter-spacing: -.03em; line-height: 1.15; }
    p { margin: 10px 0 0; max-width: 38rem; color: #3d4b63; }
    .bar { height: 3px; margin-top: 22px; overflow: hidden; border-radius: 99px; background: #e4ebf4; }
    .bar::before { content: ""; display: block; width: 34%; height: 100%; border-radius: inherit; background: #2436b0; animation: load 1.05s ease-in-out infinite alternate; }
    @keyframes load { to { transform: translateX(180%); } }
    @media print { body { background: #fff; } .sheet { width: auto; margin: 0; box-shadow: none; } }
  </style></head><body id="linear-print-root"><main class="sheet"><p class="eyebrow">LinearBits</p><h1>${heading}</h1><p>${detail}</p>${options.busy ? '<div class="bar" aria-hidden="true"></div>' : ''}</main></body></html>`;
}
