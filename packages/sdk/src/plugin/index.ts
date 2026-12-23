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
export {
  appendCourseCheckpoint,
  applyCourseItemOverrides,
  buildAuthoredCourseCurriculum,
  buildCoursePackNavigation,
  buildCurriculumNavigation,
  withChapterCheckpoints,
} from './courseAuthoring.js';
export type {
  AuthoredChapterCheckpoint,
  AuthoredCheckpoint,
  AuthoredCheckpointMetadata,
  AuthoredCourse,
  AuthoredCourseItem,
  AuthoredCourseNavigation,
  AuthoredLesson,
  AuthoredLessonBlock,
  ChapterCheckpointOptions,
  CourseChapterNavigation,
  CourseItemOverrides,
  CoursePackNavigation,
} from './courseAuthoring.js';
export { buildLanguageCurriculum } from './languageCurriculum.js';
export type { LanguageCurriculumOptions } from './languageCurriculum.js';
export { defineCourseToolkit, validateCourseToolkit } from './courseToolkit.js';
export type {
  CourseCalculatorInput,
  CourseCalculatorPreset,
  CourseCalculatorSpec,
  CourseComparisonMatrix,
  CourseComparisonRow,
  CourseDecisionNode,
  CourseDecisionOption,
  CourseDecisionTree,
  CourseIdiomPair,
  CourseIdiomTranslator,
  CourseMemoryInspector,
  CourseMemoryScenario,
  CourseMemoryStep,
  CourseRealWorldScenario,
  CourseRefactorClinic,
  CourseRefactorDrill,
  CourseReferenceCard,
  CourseReferenceDeck,
  CourseToolkit,
} from './courseToolkit.js';
export {
  buildMicroCodingCourse,
  buildMicroCodingLessons,
  buildMicroCodingTopics,
  microCodingConceptCoverage,
} from './microCodingAuthoring.js';
export type {
  MicroCodingConceptCoverage,
  MicroCodingConceptSources,
  MicroCodingLanguage,
  MicroCodingLessonSpec,
  MicroCodingTopicSpec,
} from './microCodingAuthoring.js';
export type * from './lessonBook.js';
export {
  validateLanguageAdapter,
  validateLanguageAdapterExtras,
  validatePluginPack,
  validateProblemAnimation,
  validateProblemVariant,
} from './validators.js';
export { buildModuleRegistry, buildPluginRegistry } from './registry.js';
export type { HostModuleSpec, ModuleRegistryOptions, PluginPackEntry } from './registry.js';
export { HOST_API_VERSION, SUPPORTED_API_VERSIONS } from './contract.js';
export { definePlugin, isPluginManifest, validatePlugin } from './manifest.js';
export type { PluginKind, PluginManifest, PluginValidationResult } from './manifest.js';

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
