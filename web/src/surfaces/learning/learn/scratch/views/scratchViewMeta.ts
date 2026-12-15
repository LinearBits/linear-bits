import { Bookmark, Brain, Hash, MessageCircle, NotebookPen, type LucideIcon } from 'lucide-react';
import type { ScratchViewKey } from '@/store/persistence/scratchViews';

export interface ScratchViewMeta {
  readonly label: string;
  readonly icon: LucideIcon;
  /** One line on what collects in the view. */
  readonly hint: string;
}

export const SCRATCH_VIEW_META: Readonly<Record<ScratchViewKey, ScratchViewMeta>> = {
  bookmarks: { label: 'Bookmarks', icon: Bookmark, hint: 'Problems you saved' },
  tags: { label: 'Tags', icon: Hash, hint: 'Problems filed under your own words' },
  notes: { label: 'Problem notes', icon: NotebookPen, hint: 'Notes you wrote on problems' },
  rooms: { label: 'Memory rooms', icon: Brain, hint: 'The painting you set for each problem' },
  comments: { label: 'Comments', icon: MessageCircle, hint: 'What you posted for other learners' },
};
