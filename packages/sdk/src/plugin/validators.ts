import { SUPPORTED_API_VERSIONS } from './contract.js';
import {
  isNonEmptyString as nonempty,
  isPlainObject as object,
  isValidId as validId,
  toValidationResult as result,
  validateEntryList as validateList,
} from './validationHelpers.js';
import type {
  LanguageAdapterSpec,
  LinearPadPluginPack,
  ProblemAnimationExtensionSpec,
  ProblemVariantSpec,
  ValidationResult,
} from './types.js';

const PACK_ID = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const LANGUAGE_ID = /^[a-z][a-z0-9+#-]*$/;
const SEMVER =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

const DIFFICULTIES = ['Easy', 'Medium', 'Hard'];
const JUDGE_LANGUAGES = new Set(['go', 'golang', 'python', 'python3', 'py', 'java']);
const LANG_FAMILIES = ['web', 'script', 'systems', 'jvm', 'other'];
const LANG_TONES = ['accent', 'good', 'team1', 'team2'];

export function validateProblemAnimation(spec: ProblemAnimationExtensionSpec): ValidationResult {
  if (!object(spec) || !object(spec.meta)) return result(['problem animation requires meta']);
  const { meta } = spec;
  const label = `problem animation "${meta.id}"`;
  const errors: string[] = [];
  if (!validId(meta.id)) errors.push(`${label} requires a lowercase kebab-case ID`);
  if (!nonempty(meta.title) || !nonempty(meta.summary))
    errors.push(`${label} requires title and summary`);
  if (!DIFFICULTIES.includes(meta.difficulty)) errors.push(`${label} has an invalid difficulty`);
  if (!Array.isArray(meta.tags) || !meta.tags.every(nonempty))
    errors.push(`${label} requires a tags array`);
  if (typeof spec.load !== 'function') errors.push(`${label} requires load()`);
  return result(errors);
}

export function validateProblemVariant(spec: ProblemVariantSpec): ValidationResult {
  if (!object(spec)) return result(['variant group must be an object']);
  const label = `variant group "${spec.problemId}"`;
  const errors: string[] = [];
  if (!validId(spec.problemId)) errors.push(`${label} requires a lowercase kebab-case problemId`);
  const animations = Array.isArray(spec.animations) ? spec.animations : [];
  if (!animations.length || !animations.every((id) => validId(id))) {
    errors.push(`${label} requires valid animation IDs`);
  }
  if (!animations.includes(spec.problemId))
    errors.push(`${label} must include its canonical animation`);
  if (new Set(animations).size !== animations.length)
    errors.push(`${label} repeats an animation ID`);
  if (spec.default !== undefined && !animations.includes(spec.default)) {
    errors.push(`${label} default must be one of its animations`);
  }
  if (
    spec.labels !== undefined &&
    (!object(spec.labels) ||
      Object.entries(spec.labels).some(
        ([id, label]) => !animations.includes(id) || !nonempty(label),
      ))
  ) {
    errors.push(`${label} labels must name animations in the group and contain text`);
  }
  return result(errors);
}

export function validateLanguageAdapterExtras(spec: LanguageAdapterSpec, errors: string[]): void {
  const label = `language "${spec.id}"`;
  if (
    spec.short !== undefined &&
    (typeof spec.short !== 'string' || !spec.short.trim() || spec.short.length > 4)
  ) {
    errors.push(`${label} short monogram must be 1-4 characters`);
  }
  if (spec.family !== undefined && !LANG_FAMILIES.includes(spec.family)) {
    errors.push(`${label} has invalid family`);
  }
  if (spec.tone !== undefined && !LANG_TONES.includes(spec.tone)) {
    errors.push(`${label} has invalid tone`);
  }
  if (
    spec.lineComment !== undefined &&
    (!nonempty(spec.lineComment) || spec.lineComment.length > 8)
  ) {
    errors.push(`${label} lineComment must be 1-8 characters`);
  }
  if (spec.loadLanguageSupport !== undefined && typeof spec.loadLanguageSupport !== 'function') {
    errors.push(`${label} loadLanguageSupport must be a function`);
  }
  if (spec.executeScratch !== undefined && typeof spec.executeScratch !== 'function') {
    errors.push(`${label} executeScratch must be a function`);
  }
}

export function validateLanguageAdapter(spec: LanguageAdapterSpec): ValidationResult {
  if (!object(spec)) return result(['language adapter must be an object']);
  const label = `language "${spec.id}"`;
  const aliases = spec.aliases ?? [];
  const errors: string[] = [];
  if (
    !validId(spec.id, LANGUAGE_ID) ||
    !Array.isArray(aliases) ||
    !aliases.every((alias) => validId(alias, LANGUAGE_ID))
  ) {
    errors.push(`${label} requires valid lowercase ID and aliases`);
  }
  if (Array.isArray(aliases) && [spec.id, ...aliases].some((id) => JUDGE_LANGUAGES.has(id))) {
    errors.push(`${label} cannot override a language reserved for the attested production judge`);
  }
  if (!nonempty(spec.label) || !/^\.[a-z0-9]+$/.test(spec.fileExtension)) {
    errors.push(`${label} requires a label and file extension`);
  }
  validateLanguageAdapterExtras(spec, errors);
  return result(errors);
}

const BACKEND_MODULE = /^[a-z][a-z0-9]*(?:[-_][a-z0-9]+)*$/;

function validateModuleFields(pack: LinearPadPluginPack, errors: string[]) {
  const label = `plugin pack "${pack.id}"`;
  if (
    pack.category !== undefined &&
    (typeof pack.category !== 'string' || !pack.category.trim() || pack.category.length > 40)
  ) {
    errors.push(`${label} category must be 1-40 characters`);
  }
  if (pack.requires !== undefined) {
    if (!Array.isArray(pack.requires)) {
      errors.push(`${label} requires must be an array of pack IDs`);
    } else {
      const seen = new Set<string>();
      for (const id of pack.requires as unknown[]) {
        if (!validId(id, PACK_ID)) errors.push(`${label} requires invalid pack ID "${String(id)}"`);
        else if (id === pack.id) errors.push(`${label} cannot require itself`);
        else if (seen.has(id)) errors.push(`${label} requires "${id}" more than once`);
        else seen.add(id);
      }
    }
  }
  if (
    pack.backendModule !== undefined &&
    (typeof pack.backendModule !== 'string' || !BACKEND_MODULE.test(pack.backendModule))
  ) {
    errors.push(
      `${label} backendModule "${String(pack.backendModule)}" must be lowercase letters, digits, - or _`,
    );
  }
}

export function validatePluginPack(pack: LinearPadPluginPack): ValidationResult {
  if (!object(pack)) return result(['plugin pack must be an object']);
  const errors: string[] = [];
  if (!validId(pack.id, PACK_ID))
    errors.push(`plugin pack ID "${pack.id}" must be lowercase kebab-case`);
  if (!SUPPORTED_API_VERSIONS.includes(pack.apiVersion)) {
    errors.push(
      `plugin pack "${pack.id}" targets apiVersion ${String(pack.apiVersion)}, but this Linear Pad supports ${SUPPORTED_API_VERSIONS.join(', ')}`,
    );
  }
  if (typeof pack.version !== 'string' || !SEMVER.test(pack.version)) {
    errors.push(`plugin pack "${pack.id}" must use a semantic version`);
  }
  if (
    pack.description !== undefined &&
    (!nonempty(pack.description) || pack.description.length > 280)
  ) {
    errors.push(`plugin pack "${pack.id}" description must be 1-280 characters`);
  }
  if (
    pack.trackSection !== undefined &&
    (typeof pack.trackSection !== 'string' ||
      !pack.trackSection.trim() ||
      pack.trackSection.length > 40)
  ) {
    errors.push(`plugin pack "${pack.id}" trackSection must be 1-40 characters`);
  }
  validateModuleFields(pack, errors);

  const idPrefix = `ext-${pack.id}-`;
  function requireNamespace(ids: readonly string[]) {
    for (const id of ids) {
      if (!id.startsWith(idPrefix)) errors.push(`"${id}" must start with "${idPrefix}"`);
    }
  }
  if (validateList(pack.problems, 'problems', validateProblemAnimation, errors)) {
    requireNamespace(pack.problems.map((entry) => entry.meta.id));
  }
  if (validateList(pack.variants, 'variants', validateProblemVariant, errors)) {
    requireNamespace(pack.variants.map((entry) => entry.problemId));
  }
  validateList(pack.languages, 'languages', validateLanguageAdapter, errors);
  return result(errors);
}
