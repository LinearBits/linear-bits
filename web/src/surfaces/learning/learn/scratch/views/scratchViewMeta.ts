import {
  AwardIcon,
  BookmarkIcon,
  BrainIcon,
  HashIcon,
  MessageCircleIcon,
  NotebookPenIcon,
  type LucideIcon,
} from 'lucide-react';
import type { ScratchViewKey } from '@/store/persistence/scratchViews';

export interface ScratchViewMeta {
  readonly label: string;
  readonly icon: LucideIcon;
  /** One line on what collects in the view. */
  readonly hint: string;
}

export const SCRATCH_VIEW_META: Readonly<Record<ScratchViewKey, ScratchViewMeta>> = {
  bookmarks: { label: 'Bookmarks', icon: BookmarkIcon, hint: 'Problems you saved' },
  tags: { label: 'Tags', icon: HashIcon, hint: 'Problems filed under your own words' },
  notes: { label: 'Problem notes', icon: NotebookPenIcon, hint: 'Notes you wrote on problems' },
  stories: {
    label: 'STAR stories',
    icon: AwardIcon,
    hint: 'Behavioral & technical leadership stories for interviews',
  },
  rooms: { label: 'Memory rooms', icon: BrainIcon, hint: 'The painting you set for each problem' },
  comments: {
    label: 'Comments',
    icon: MessageCircleIcon,
    hint: 'What you posted for other learners',
  },
};
