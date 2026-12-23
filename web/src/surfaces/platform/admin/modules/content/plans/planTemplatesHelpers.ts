import { type ApiContentCourse } from '@linearbits/shared/api/types';
import { type CsvColumn } from '@admin/lib/csv';
import { slugify } from '@admin/shell/forms/adminFormUi';
import { type AdminPlanTemplate, type PlanTemplateWrite } from './planTemplatesApi';

export type Draft = {
  id: string;
  title: string;
  tagline: string;
  icon: string;
  accent: string;
  targetMinutes: string;
  sortOrder: number;
  itemIds: string[];
};

export const PLAN_TEMPLATE_CSV_COLUMNS: readonly CsvColumn<AdminPlanTemplate>[] = [
  { header: 'id', value: (t) => t.id },
  { header: 'title', value: (t) => t.title },
  { header: 'tagline', value: (t) => t.tagline },
  { header: 'status', value: (t) => t.status },
  { header: 'sort_order', value: (t) => t.sortOrder },
  { header: 'is_free_set', value: (t) => t.isFreeSet },
  { header: 'target_minutes', value: (t) => t.targetMinutes },
  { header: 'item_count', value: (t) => t.stats.itemCount },
  { header: 'unresolved_count', value: (t) => t.stats.unresolvedCount },
  { header: 'referenced_plan_count', value: (t) => t.referencedPlanCount },
  { header: 'version', value: (t) => t.version },
  { header: 'published_at', value: (t) => t.publishedAt },
  { header: 'archived_at', value: (t) => t.archivedAt },
  { header: 'created_at', value: (t) => t.createdAt },
  { header: 'updated_at', value: (t) => t.updatedAt },
];

export const EMPTY_DRAFT: Draft = {
  id: '',
  title: '',
  tagline: '',
  icon: 'BookMarked',
  accent: '',
  targetMinutes: '',
  sortOrder: 0,
  itemIds: [],
};

export function draftFromTemplate(template: AdminPlanTemplate): Draft {
  return {
    id: template.id,
    title: template.title,
    tagline: template.tagline,
    icon: template.icon,
    accent: template.accent ?? '',
    targetMinutes: template.targetMinutes?.toString() ?? '',
    sortOrder: template.sortOrder,
    itemIds: template.items.map((item) => item.itemId),
  };
}

export function normalizeDraft(draft: Draft, creating: boolean): PlanTemplateWrite {
  return {
    ...(creating ? { id: slugify(draft.id || draft.title) } : {}),
    title: draft.title.trim(),
    tagline: draft.tagline.trim(),
    icon: draft.icon.trim() || 'BookMarked',
    accent: draft.accent.trim() || null,
    targetMinutes: draft.targetMinutes.trim() ? Number(draft.targetMinutes) : null,
    sortOrder: Number(draft.sortOrder) || 0,
    itemIds: draft.itemIds,
  };
}

export function validateDraft(draft: Draft, creating: boolean) {
  if (!draft.title.trim()) return 'Title is required.';
  if (creating && !slugify(draft.id || draft.title)) return 'A valid template id is required.';
  if (draft.accent && !/^#[0-9a-f]{6}$/i.test(draft.accent)) {
    return 'Accent must be a six-digit hex color.';
  }
  const minutes = Number(draft.targetMinutes);
  if (
    draft.targetMinutes.trim() &&
    (!Number.isInteger(minutes) || minutes < 1 || minutes > 10080)
  ) {
    return 'Target minutes must be a whole number between 1 and 10080.';
  }
  if (
    !Number.isInteger(draft.sortOrder) ||
    draft.sortOrder < -1_000_000 ||
    draft.sortOrder > 1_000_000
  ) {
    return 'Sort order must be a whole number between -1000000 and 1000000.';
  }
  return '';
}

export type CatalogOption = {
  id: string;
  title: string;
  live: boolean;
  difficulty: string | undefined;
  estimatedMinutes: number;
};

export function flattenCatalog(courses: ApiContentCourse[] | null): CatalogOption[] {
  const items: CatalogOption[] = [];
  for (const course of courses ?? []) {
    for (const topic of course.topics ?? []) {
      for (const item of topic.items ?? []) {
        items.push({
          id: item.id,
          title: item.title || item.id,
          live: !course.archived && !topic.archived && !item.archived && item.published !== false,
          difficulty: item.difficulty,
          estimatedMinutes: item.estimatedMinutes ?? 15,
        });
      }
    }
  }
  return items.sort((a, b) => a.title.localeCompare(b.title) || a.id.localeCompare(b.id));
}

export type PendingAction = 'publish' | 'archive' | 'restore' | 'delete' | null;

export function actionTitle(action: Exclude<PendingAction, null>, title: string) {
  if (action === 'publish') return `Publish ${title}?`;
  if (action === 'archive') return `Archive ${title}?`;
  if (action === 'restore') return `Restore ${title}?`;
  return `Delete ${title}?`;
}

export function actionLabel(action: Exclude<PendingAction, null>) {
  if (action === 'publish') return 'Publish template';
  if (action === 'archive') return 'Archive template';
  if (action === 'restore') return 'Restore template';
  return 'Delete template';
}

export function actionDescription(
  action: Exclude<PendingAction, null>,
  template: AdminPlanTemplate | null,
) {
  if (action === 'publish') {
    return 'This makes the validated ordered plan available to every learner immediately.';
  }
  if (action === 'archive') {
    return 'Learners can no longer start this template. Existing learner plans keep their history.';
  }
  if (action === 'restore') {
    return 'This returns the template to draft. Review it before publishing again.';
  }
  return `This permanently removes “${template?.title ?? 'this template'}” and its ordered items. It cannot be undone.`;
}
