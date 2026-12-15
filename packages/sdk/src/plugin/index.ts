import type {
  LanguageAdapterSpec,
  LinearPadPluginPack,
  ProblemAnimationExtensionSpec,
  ProblemVariantSpec,
} from './types.js';

export type * from './types.js';
export type { PackCurriculum } from './packCurriculum.js';
export type { PackLesson, PackLessonBlock } from './packCurriculum.js';
export type { PackProblem } from './packCurriculum.js';
export type { PackCourseMigration } from './packCurriculum.js';
export * from './courseAuthoring.js';
export * from './languageCurriculum.js';
export * from './courseToolkit.js';
export * from './microCodingAuthoring.js';
export type * from './lessonBook.js';
export * from './validators.js';
export * from './registry.js';
export * from './contract.js';
export * from './manifest.js';

export function defineProblemAnimation(
  spec: ProblemAnimationExtensionSpec,
): ProblemAnimationExtensionSpec {
  return spec;
}

export function defineProblemVariant(spec: ProblemVariantSpec): ProblemVariantSpec {
  return spec;
}

export function defineLanguageAdapter(spec: LanguageAdapterSpec): LanguageAdapterSpec {
  return spec;
}

export function definePluginPack(pack: LinearPadPluginPack): LinearPadPluginPack {
  return pack;
}
