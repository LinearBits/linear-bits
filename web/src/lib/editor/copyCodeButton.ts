import type { Extension } from '@codemirror/state';
import { EditorView, ViewPlugin, type ViewUpdate } from '@codemirror/view';
import { copyText } from '@linearbits/shared/browser/clipboard';

const COPIED_MS = 1500;
const SVG_NS = 'http://www.w3.org/2000/svg';

type IconPart = readonly [tag: 'path' | 'rect', attrs: Readonly<Record<string, string>>];

const COPY_ICON: readonly IconPart[] = [
  ['rect', { width: '14', height: '14', x: '8', y: '8', rx: '2', ry: '2' }],
  ['path', { d: 'M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2' }],
];
const CHECK_ICON: readonly IconPart[] = [['path', { d: 'M20 6 9 17l-5-5' }]];

function icon(parts: readonly IconPart[]): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  for (const [name, value] of Object.entries({
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': '2',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true',
  })) {
    svg.setAttribute(name, value);
  }
  for (const [tag, attrs] of parts) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
    svg.appendChild(node);
  }
  return svg;
}

class CopyCodeButton {
  private readonly button = document.createElement('button');
  private timer: number | null = null;

  constructor(private readonly view: EditorView) {
    const button = this.button;
    button.type = 'button';
    button.className = 'cm-copy-code';
    button.title = 'Copy code';
    // Keep the editor's focus and selection: the click copies, it does not move the caret.
    button.addEventListener('mousedown', (event) => event.preventDefault());
    button.addEventListener('click', () => void this.copy());
    this.render('idle');
    this.sync();
    view.dom.appendChild(button);
  }

  update(update: ViewUpdate): void {
    if (update.docChanged) this.sync();
  }

  destroy(): void {
    if (this.timer !== null) window.clearTimeout(this.timer);
    this.button.remove();
  }

  private sync(): void {
    this.button.hidden = this.view.state.doc.length === 0;
  }

  private render(state: 'idle' | 'copied' | 'failed'): void {
    const copied = state === 'copied';
    const label = document.createElement('span');
    label.textContent = copied ? 'Copied' : state === 'failed' ? 'Copy failed' : 'Copy';
    this.button.replaceChildren(icon(copied ? CHECK_ICON : COPY_ICON), label);
    this.button.setAttribute(
      'aria-label',
      copied ? 'Code copied' : state === 'failed' ? 'Could not copy code' : 'Copy code',
    );
    this.button.toggleAttribute('data-copied', copied);
  }

  private async copy(): Promise<void> {
    const ok = await copyText(this.view.state.doc.toString());
    if (!this.button.isConnected) return;
    this.render(ok ? 'copied' : 'failed');
    if (this.timer !== null) window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => {
      this.timer = null;
      this.render('idle');
    }, COPIED_MS);
  }
}

const copyCodeTheme = EditorView.baseTheme({
  '& .cm-copy-code': {
    position: 'absolute',
    top: '6px',
    right: '14px',
    // Above the gutters (200), under panels (300) and tooltips (500).
    zIndex: '250',
    display: 'inline-flex',
    alignItems: 'center',
    gap: '4px',
    height: '22px',
    padding: '0 7px',
    border: '1px solid var(--border, rgba(127, 127, 127, 0.35))',
    borderRadius: '6px',
    background: 'color-mix(in srgb, var(--surface-2, #f4f4f5) 92%, transparent)',
    backdropFilter: 'blur(6px)',
    color: 'var(--text-2, #52525b)',
    font: '500 11px/1 var(--sans, system-ui, sans-serif)',
    cursor: 'pointer',
    opacity: '0',
    pointerEvents: 'none',
    transition: 'opacity 120ms ease, color 120ms ease, border-color 120ms ease',
  },
  '& .cm-copy-code[hidden]': { display: 'none' },
  '& .cm-copy-code svg': { width: '12px', height: '12px', flexShrink: '0' },
  '&:hover .cm-copy-code, & .cm-copy-code:focus-visible, & .cm-copy-code[data-copied]': {
    opacity: '1',
    pointerEvents: 'auto',
  },
  '& .cm-copy-code:hover, & .cm-copy-code:focus-visible': {
    color: 'var(--text, #18181b)',
    borderColor: 'var(--accent, #6366f1)',
    outline: 'none',
  },
  '& .cm-copy-code[data-copied]': {
    color: 'var(--good, #16a34a)',
    borderColor: 'color-mix(in srgb, var(--good, #16a34a) 55%, transparent)',
  },
  // No hover on touch screens: keep the button in reach. Inside an at-rule a
  // selector takes no `&` (style-mod would put the at-rule text there).
  '@media (hover: none)': {
    '.cm-copy-code': { opacity: '0.85', pointerEvents: 'auto' },
  },
});

/** A floating "Copy" button that shows while the pointer is over the editor. */
export function copyCodeButton(): Extension {
  return [ViewPlugin.fromClass(CopyCodeButton), copyCodeTheme];
}
