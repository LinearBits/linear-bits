import type { CurriculumRole } from '@linearbits/shared/api/learningContracts';

export type TrackId = string;
export type Difficulty = 'Easy' | 'Medium' | 'Hard';
export type ItemKind = 'problem' | 'reading' | 'quiz';
export type ItemStatus = 'todo' | 'in-progress' | 'done';
export type { CurriculumRole };

interface SourceLink {
  label: string;
  url: string;
}

type AccessTier = 'free' | 'pro';

export interface ItemDef {
  id: string;
  kind: ItemKind;
  pluginId?: string;
  lessonId?: string;
  title?: string;
  summary?: string;
  difficulty?: Difficulty;
  tags?: string[];
  source?: SourceLink;
  estimatedMinutes?: number;
  status?: ItemStatus;
  prereqs?: string[];
  svg?: string;
  icon?: string;
  gist?: string;
  lessonBody?: unknown;
  curriculumRole?: CurriculumRole;
  requiredForCompletion?: boolean;
  skillIds?: string[];
  learningObjectives?: string[];
  contentVersion?: string;
  passPct?: number;
  accessTier?: AccessTier;
  locked?: boolean;
  unlock?: {
    offer_id?: string;
    required_offer_id?: string;
    required_plan?: string;
    min_plan?: string;
    price_cents?: number;
    entitlement?: string;
    required_entitlement?: string;
    preview?: boolean;
    requires_auth?: boolean;
    access?: 'read';
  };
}

export interface TopicDef {
  id: string;
  title: string;
  summary?: string;
  items: ItemDef[];
}

export interface CourseDef {
  id: string;
  courseGroupId?: string;
  title: string;
  summary?: string;
  icon?: string;
  topics: TopicDef[];
}

/** A fully resolved item used throughout the app. */
export interface Item {
  id: string;
  kind: ItemKind;
  pluginId?: string;
  lessonId?: string;
  title: string;
  summary?: string;
  difficulty?: Difficulty;
  tags: string[];
  source?: SourceLink;
  estimatedMinutes?: number;
  status: ItemStatus;
  prereqs: string[];
  courseId: string;
  topicId: string;
  svg?: string;
  icon?: string;
  gist?: string;
  lessonBody?: unknown;
  curriculumRole: CurriculumRole;
  requiredForCompletion: boolean;
  skillIds: string[];
  learningObjectives: string[];
  contentVersion: string;
  passPct?: number;
  accessTier?: AccessTier;
  locked?: boolean;
  unlock?: ItemDef['unlock'];
}

export interface Topic {
  id: string;
  title: string;
  summary?: string;
  courseId: string;
  items: Item[];
}

export interface Course {
  id: string;
  title: string;
  summary?: string;
  icon?: string;
  topics: Topic[];
}
