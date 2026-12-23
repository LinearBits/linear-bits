import { Code2Icon, FileTextIcon, PencilIcon } from 'lucide-react';
import type { ScratchItem } from '@/store/persistence/multiScratchStore';
import type { ScratchType } from '@/store/persistence/scratchTemplates';
import { scratchViewKey, type ScratchViewKey } from '@/store/persistence/scratchViews';
import { SCRATCH_VIEW_META } from '../views/scratchViewMeta';

/** What one workspace tab holds: a scratch the learner writes in, or a library view. */
export type ScratchTab =
  | { readonly kind: 'pad'; readonly id: string; readonly scratch: ScratchItem }
  | { readonly kind: 'view'; readonly id: string; readonly view: ScratchViewKey };

export function resolveScratchTab(
  id: string,
  scratches: readonly ScratchItem[],
): ScratchTab | null {
  const view = scratchViewKey(id);
  if (view) return { kind: 'view', id, view };
  const scratch = scratches.find((s) => s.id === id);
  return scratch ? { kind: 'pad', id, scratch } : null;
}

export function scratchTabTitle(tab: ScratchTab): string {
  return tab.kind === 'view' ? SCRATCH_VIEW_META[tab.view].label : tab.scratch.title;
}

export const SCRATCH_TYPE_LABEL: Readonly<Record<ScratchType, string>> = {
  code: 'Code',
  whiteboard: 'Whiteboards',
  markdown: 'Notes',
};

export function ScratchTypeIcon({
  type,
  className = 'h-3.5 w-3.5',
}: {
  type: ScratchType;
  className?: string;
}) {
  switch (type) {
    case 'code':
      return <Code2Icon className={`${className} shrink-0 text-accent`} aria-hidden="true" />;
    case 'whiteboard':
      return <PencilIcon className={`${className} shrink-0 text-warn`} aria-hidden="true" />;
    case 'markdown':
      return <FileTextIcon className={`${className} shrink-0 text-good`} aria-hidden="true" />;
  }
}

export function ScratchTabIcon({
  tab,
  className = 'h-3.5 w-3.5',
}: {
  tab: ScratchTab;
  className?: string;
}) {
  if (tab.kind === 'pad') return <ScratchTypeIcon type={tab.scratch.type} className={className} />;
  const Icon = SCRATCH_VIEW_META[tab.view].icon;
  return <Icon className={`${className} shrink-0 scratch-ws__view-icon`} aria-hidden />;
}
