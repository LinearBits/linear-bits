import { SCRATCH_TEMPLATES } from '@/store/persistence/scratchTemplates';
import { BOARD_TEMPLATES } from './scratchBoards';
import { CODE_TEMPLATES } from './scratchCode';
import { NOTE_TEMPLATES } from './scratchNotes';
import type { ScratchPadTemplate } from './scratchTemplateModel';

export const SCRATCH_TEMPLATE_CATEGORIES = [
  { id: 'note', label: 'Notes' },
  { id: 'whiteboard', label: 'Whiteboards' },
  { id: 'code', label: 'Code' },
] as const;

const starters: readonly ScratchPadTemplate[] = SCRATCH_TEMPLATES.map((template) => ({
  id: template.id,
  title: template.title,
  description: template.description,
  category: template.type === 'markdown' ? 'note' : template.type,
  tags: template.tags,
  payload: {
    type: template.type,
    codeLang: template.codeLang,
    title: template.title,
    tags: template.tags,
    content: template.content,
  },
}));

/** Every ready pad: the six that load with the app, and the larger set that loads with the gallery. */
export const SCRATCH_LIBRARY: readonly ScratchPadTemplate[] = [
  ...NOTE_TEMPLATES,
  ...BOARD_TEMPLATES,
  ...CODE_TEMPLATES,
  ...starters,
];
