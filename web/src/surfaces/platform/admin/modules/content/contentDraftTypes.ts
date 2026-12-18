import {
  type ApiContentCourse,
  type ApiContentItem,
  type ApiContentProblem,
  type ApiContentSolution,
  type ApiContentTopic,
  type ApiProblemAnimation,
} from '@linearbits/shared/api/types';
import { mapSolutions, type ContentSelection } from './contentSelection';

/** Drafts a refresh must leave alone because they hold unsaved operator work. */
export type KeepDirtyDrafts = {
  course?: boolean;
  topic?: boolean;
  item?: boolean;
  problem?: boolean;
};

export type VersionedDraft = 'course' | 'item' | 'problem';

export type AfterMutateOpts = {
  clearSelection?: boolean;
  preserveDirty?: boolean;
  /**
   * A create or duplicate, with the selection it started from. While that is
   * still selected the caller opens the new record itself, so nothing is
   * re-seeded here; a row picked since is treated as picked mid-reload.
   */
  createdFrom?: { selection: ContentSelection };
};

export interface CourseDraft {
  id: string;
  title: string;
  summary: string;
  icon: string;
  group: string;
  family: string;
  sortOrder: number;
}

export interface TopicDraft {
  id: string;
  title: string;
  summary: string;
  sortOrder: number;
}

export interface ItemDraft {
  id: string;
  title: string;
  summary: string;
  topicId: string;
  kind: string;
  difficulty: string;
  problemId: string;
  pluginId: string;
  svg: string;
  icon: string;
  prereqs: string;
  curriculumRole: NonNullable<ApiContentItem['curriculumRole']>;
  requiredForCompletion: boolean;
  skillIds: string;
  learningObjectives: string;
  contentVersion: string;
  estimatedMinutes: number;
  sortOrder: number;
  lessonBody: string;
}

export interface ProblemDraft {
  title: string;
  difficulty: string;
  summary: string;
  pattern: string;
  visual: string;
  timeComplexity: string;
  spaceComplexity: string;
  narrative: string;
  gist: string;
  svg: string;
  icon: string;
  pluginId: string;
  sourceUrl: string;
  tags: string;
  solutions: ApiContentSolution[];
  animations: ApiProblemAnimation[];
  extra: string;
}

export type CreateDraft =
  | { type: 'course'; id: string; title: string }
  | { type: 'topic'; course: ApiContentCourse; id: string; title: string }
  | {
      type: 'item';
      course: ApiContentCourse;
      topic: ApiContentTopic;
      id: string;
      title: string;
      kind: 'problem' | 'reading' | 'quiz';
    };

export type PendingDelete = {
  kind: 'course' | 'topic' | 'item' | 'problem';
  id: string;
};

export const TITLE_REQUIRED = 'Title is required.';

export const EMPTY_COURSE_DRAFT: CourseDraft = {
  id: '',
  title: '',
  summary: '',
  icon: 'BookOpen',
  group: 'curated',
  family: 'Algorithms',
  sortOrder: 0,
};

export const EMPTY_TOPIC_DRAFT: TopicDraft = {
  id: '',
  title: '',
  summary: '',
  sortOrder: 0,
};

export const EMPTY_ITEM_DRAFT: ItemDraft = {
  id: '',
  title: '',
  summary: '',
  topicId: '',
  kind: 'problem',
  difficulty: 'Medium',
  problemId: '',
  pluginId: '',
  svg: '',
  icon: '',
  prereqs: '',
  curriculumRole: 'core',
  requiredForCompletion: true,
  skillIds: '',
  learningObjectives: '',
  contentVersion: '1',
  estimatedMinutes: 15,
  sortOrder: 0,
  lessonBody: '',
};

export const EMPTY_PROBLEM_DRAFT: ProblemDraft = {
  title: '',
  difficulty: 'Medium',
  summary: '',
  pattern: '',
  visual: '',
  timeComplexity: '',
  spaceComplexity: '',
  narrative: '',
  gist: '',
  svg: '',
  icon: '',
  pluginId: '',
  sourceUrl: '',
  tags: '',
  solutions: [],
  animations: [],
  extra: '',
};

/** Editor text for a jsonb column: '' for NULL, strings as stored, objects pretty-printed. */
export function jsonText(value: unknown): string {
  if (value == null) return '';
  return typeof value === 'string' ? value : JSON.stringify(value, null, 2);
}

/** A PUT the server refused because the record changed after it was loaded. */
export function isStaleWrite(res: { ok: boolean }): boolean {
  return !res.ok && (res as { status?: number }).status === 409;
}

/** The revision token an update sends back, when the loaded copy carried one. */
export function expectedVersion(updatedAt: string | undefined): { expectedUpdatedAt?: string } {
  return updatedAt ? { expectedUpdatedAt: updatedAt } : {};
}

export function snapshotHasLessonBody(snapshot: string): boolean {
  if (!snapshot) return false;
  try {
    const parsed = JSON.parse(snapshot) as { lessonBody?: unknown };
    return typeof parsed.lessonBody === 'string' && parsed.lessonBody.trim().length > 0;
  } catch {
    // An unreadable snapshot is treated as "had a body": sending null would
    // wipe stored blocks rather than fail closed.
    return true;
  }
}

export function buildCourseDraft(course: ApiContentCourse): CourseDraft {
  return {
    id: course.id,
    title: course.title,
    summary: course.summary ?? '',
    icon: course.icon || 'BookOpen',
    group: course.group,
    family: course.family,
    sortOrder: course.sortOrder ?? 0,
  };
}

export function buildTopicDraft(topic: ApiContentTopic): TopicDraft {
  return {
    id: topic.id,
    title: topic.title,
    summary: topic.summary ?? '',
    sortOrder: topic.sortOrder ?? 0,
  };
}

export function buildItemDraft(topic: ApiContentTopic | null, item: ApiContentItem): ItemDraft {
  return {
    id: item.id,
    title: item.title,
    summary: item.summary ?? '',
    topicId: topic?.id ?? '',
    kind: item.kind,
    // Go marshals these columns as plain strings, so a NULL arrives as ''.
    // `??` would keep it, and the server then rejects the empty value on
    // the next save while the control looks perfectly filled in. Only a
    // problem gets the default: `defaultItemInput` creates readings and
    // quizzes with a NULL difficulty, and seeding 'Medium' here wrote one
    // back on the first save of an item that never had one.
    difficulty: item.difficulty || (item.kind === 'problem' ? 'Medium' : ''),
    problemId: item.problemId ?? '',
    pluginId: item.pluginId || item.problemId || '',
    svg: item.svg ?? '',
    icon: item.icon ?? '',
    prereqs: (item.prereqs ?? []).join(', '),
    curriculumRole: item.curriculumRole || (item.kind === 'quiz' ? 'assessment' : 'core'),
    requiredForCompletion: item.requiredForCompletion ?? item.curriculumRole !== 'reference',
    skillIds: (item.skillIds ?? []).join(', '),
    learningObjectives: (item.learningObjectives ?? []).join('\n'),
    contentVersion: item.contentVersion || '1',
    estimatedMinutes: item.estimatedMinutes ?? 15,
    sortOrder: item.sortOrder ?? 0,
    lessonBody: jsonText(item.lessonBody),
  };
}

export function buildProblemDraft(p: ApiContentProblem): ProblemDraft {
  return {
    title: p.title,
    difficulty: p.difficulty,
    summary: p.summary ?? '',
    pattern: p.pattern ?? '',
    visual: p.visual ?? '',
    timeComplexity: p.timeComplexity ?? '',
    spaceComplexity: p.spaceComplexity ?? '',
    narrative: p.narrative ?? '',
    gist: p.gist ?? '',
    svg: p.svg ?? '',
    icon: p.icon ?? '',
    pluginId: p.pluginId ?? p.id,
    sourceUrl: p.sourceUrl ?? '',
    tags: (p.tags ?? []).join(', '),
    solutions: mapSolutions(p.solutions),
    animations: p.animations ?? [],
    extra: jsonText(p.extra),
  };
}
