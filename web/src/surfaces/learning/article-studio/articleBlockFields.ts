import type { BlockComponentProps } from '@/hooks/blockEditor';
import { escapeHtml } from './articleDocFormat';

export const fieldBase =
  'rounded-lg border border-edge bg-panel px-2.5 py-1.5 text-[13px] text-ink outline-none focus:border-accent focus:ring-2 focus:ring-accent/25';
export const field = `${fieldBase} w-full`;
export const label = 'block space-y-1 text-[11px] font-semibold uppercase tracking-wide text-ink3';

export function prop(block: BlockComponentProps['block'], key: string): string {
  const value = block.props?.[key];
  return typeof value === 'string' ? value : '';
}

export function listProp(block: BlockComponentProps['block'], key: string): string[] {
  const value = block.props?.[key];
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

/** `[text](https://…)` typed into a citation becomes a link when the field is left. */
export function linkifyMarkdown(html: string): string {
  return html.replace(
    /\[([^\]]+)\]\(((?:https?:\/\/|\/(?!\/|\\))[^)\s]+)\)/g,
    (_match, text: string, href: string) => {
      const externalAttrs = /^https?:\/\//i.test(href)
        ? ' target="_blank" rel="noopener noreferrer"'
        : '';
      return `<a href="${escapeHtml(href)}"${externalAttrs}>${text}</a>`;
    },
  );
}
