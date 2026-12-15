import { enrichTechSkillWithAuthoredExtras } from './techSkillExtras';
import {
  TECH_SKILL_CATEGORIES,
  TECH_SKILLS as BASE_TECH_SKILLS,
  type TechSkillCategoryDef,
  type TechSkillDef as BaseTechSkillDef,
  type TechSkillKind,
  type TechSkillRelationKind,
} from '@linearbits/encyclopedia';

export type { TechSkillKind, TechSkillRelationKind, TechSkillCategoryDef };

export interface TechSkillDef extends BaseTechSkillDef {
  /** Actionable production incident & readiness checklist items for high-stakes review. */
  productionChecklist?: readonly string[];
}

export { enrichTechSkillWithAuthoredExtras };

export const TECH_SKILLS: TechSkillDef[] = BASE_TECH_SKILLS.map((skill) =>
  enrichTechSkillWithAuthoredExtras(skill),
);

export { TECH_SKILL_CATEGORIES };
