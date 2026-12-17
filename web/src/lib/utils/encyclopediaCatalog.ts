import type {
  TechSkillCategoryDef,
  TechSkillDef,
  TechSkillKind,
  TechSkillRelationKind,
} from '@linearbits/encyclopedia';
import type { TechComparison } from '@linearbits/encyclopedia/comparisons';
import type { ReferenceStack } from '@linearbits/encyclopedia/stacks';

export type {
  ReferenceStack,
  TechComparison,
  TechSkillCategoryDef,
  TechSkillDef,
  TechSkillKind,
  TechSkillRelationKind,
};

export function loadEncyclopediaModules() {
  return Promise.all([
    import('@linearbits/encyclopedia'),
    import('@linearbits/encyclopedia/comparisons'),
    import('@linearbits/encyclopedia/stacks'),
  ]);
}
