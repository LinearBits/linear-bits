export type HubPageId = 'dashboard' | 'gallery' | 'plans' | 'problem' | 'lesson' | 'quiz';

export interface HubPageDef {
  id: HubPageId;
  label: string;
}

const HUB_PAGES: HubPageDef[] = [
  { id: 'dashboard', label: 'My Learning Studio' },
  { id: 'gallery', label: 'Library' },
  { id: 'plans', label: 'Practice' },
  { id: 'problem', label: 'Problem' },
  { id: 'lesson', label: 'Lesson' },
  { id: 'quiz', label: 'Checkpoint' },
];

export function hubPageDef(page: HubPageId): HubPageDef {
  return HUB_PAGES.find((p) => p.id === page) ?? HUB_PAGES[0]!;
}
