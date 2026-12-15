import { sanitizeLessonHtml } from '@linearbits/shared/lessons/media';

/** Tiny imperative-DOM helpers shared by the custom Editor.js block tools. */

/** Constructor options Editor.js passes to a block tool (only the parts we use). */
export type ToolCtor<TData> = {
  data?: Partial<TData>;
  config?: unknown;
  api?: unknown;
  block?: unknown;
  readOnly?: boolean;
};

export type UploadGuardConfig = {
  onSaveBlockedChange?: (tool: object, blocked: boolean) => void;
};

export function toStr(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value == null) return '';
  return String(value);
}

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  props?: Partial<HTMLElementTagNameMap[K]>,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (props) Object.assign(node, props);
  return node;
}

/** A contenteditable field that Editor.js inline tools (bold/italic/link/code) attach to. */
export function editable(
  html: string,
  placeholder: string,
  className = 'le-editable',
): HTMLDivElement {
  const node = h('div', className);
  node.setAttribute('contenteditable', 'true');
  node.dataset.placeholder = placeholder;
  node.innerHTML = sanitizeLessonHtml(html);
  return node;
}

export function labeled(label: string, control: HTMLElement): HTMLLabelElement {
  const wrap = h('label', 'le-field');
  wrap.append(h('span', 'le-label', { textContent: label }), control);
  return wrap;
}

export function iconButton(
  label: string,
  svg: string,
  className = 'le-iconbtn',
): HTMLButtonElement {
  const btn = h('button', className, { type: 'button', innerHTML: svg, title: label });
  btn.setAttribute('aria-label', label);
  return btn;
}

// 20x20 stroke icons for the Editor.js toolbox + row controls.
export const ICONS = {
  callout:
    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 9v4M12 17h.01"/><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z"/></svg>',
  code: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>',
  steps:
    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h16M4 12h16M4 18h10"/><circle cx="20" cy="18" r="1.6"/></svg>',
  keyPoints:
    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>',
  problemRef:
    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>',
  image:
    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="1.6"/><path d="m21 15-4.5-4.5L7 20"/></svg>',
  media:
    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="m10 9 5 3-5 3z"/></svg>',
  plus: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>',
  trash:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>',
} as const;
