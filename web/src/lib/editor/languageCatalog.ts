import {
  getInstalledLanguageAdapter,
  installedLanguageAdapters,
  isInstalledLanguageEnabled,
} from '@/lib/extensions/installedLanguages';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { createSiteExtensionFlags } from '@/lib/extensions/siteFlags';
import { normalizeRunLang } from '@/lib/run/runnerTypes';
import { hasOwn } from '@/lib/runtime/hasOwn';
import { BUILTIN_EDITOR_LANGUAGES } from './languageCatalogIds';

/** Visual family for grouping language pickers (Explore-style lanes). */
type LangFamily = 'web' | 'script' | 'systems' | 'jvm' | 'other';

/** Card tone — mirrors FeatureSelectorPopover accents. */
type LangTone = 'accent' | 'good' | 'team1' | 'team2';

export interface LanguageMeta {
  readonly id: string;
  /** Compact monogram shown in the dashed icon well (JS, Py, C++). */
  readonly short: string;
  readonly title: string;
  /** One-line runtime / flavor hint under the title. */
  readonly subtitle: string;
  readonly family: LangFamily;
  readonly tone: LangTone;
}

interface LanguageFamilyMeta {
  readonly id: LangFamily;
  readonly label: string;
  readonly hint: string;
}

const LANGUAGE_FAMILIES: readonly LanguageFamilyMeta[] = [
  { id: 'web', label: 'Web', hint: 'Browser & Node' },
  { id: 'script', label: 'Script', hint: 'Interpreters' },
  { id: 'systems', label: 'Systems', hint: 'Compiled' },
  { id: 'jvm', label: 'JVM', hint: 'Bytecode' },
  { id: 'other', label: 'Other', hint: 'Misc' },
];

const CATALOG = {
  javascript: {
    id: 'javascript',
    short: 'JS',
    title: 'JavaScript',
    subtitle: 'V8 · Node',
    family: 'web',
    tone: 'accent',
  },
  typescript: {
    id: 'typescript',
    short: 'TS',
    title: 'TypeScript',
    subtitle: 'Typed JS',
    family: 'web',
    tone: 'accent',
  },
  python: {
    id: 'python',
    short: 'Py',
    title: 'Python',
    subtitle: 'CPython',
    family: 'script',
    tone: 'good',
  },
  go: {
    id: 'go',
    short: 'Go',
    title: 'Go',
    subtitle: 'gc · static',
    family: 'systems',
    tone: 'team1',
  },
  java: {
    id: 'java',
    short: 'Java',
    title: 'Java',
    subtitle: 'HotSpot',
    family: 'jvm',
    tone: 'team2',
  },
  cpp: {
    id: 'cpp',
    short: 'C++',
    title: 'C++',
    subtitle: 'clang · gcc',
    family: 'systems',
    tone: 'team1',
  },
  c: {
    id: 'c',
    short: 'C',
    title: 'C',
    subtitle: 'clang · gcc',
    family: 'systems',
    tone: 'team1',
  },
  rust: {
    id: 'rust',
    short: 'Rs',
    title: 'Rust',
    subtitle: 'rustc',
    family: 'systems',
    tone: 'team1',
  },
  kotlin: {
    id: 'kotlin',
    short: 'Kt',
    title: 'Kotlin',
    subtitle: 'JVM · multi',
    family: 'jvm',
    tone: 'team2',
  },
  csharp: {
    id: 'csharp',
    short: 'C#',
    title: 'C#',
    subtitle: '.NET',
    family: 'other',
    tone: 'accent',
  },
  ruby: {
    id: 'ruby',
    short: 'Rb',
    title: 'Ruby',
    subtitle: 'MRI',
    family: 'script',
    tone: 'good',
  },
  swift: {
    id: 'swift',
    short: 'Sw',
    title: 'Swift',
    subtitle: 'Apple',
    family: 'other',
    tone: 'accent',
  },
  text: {
    id: 'text',
    short: 'Txt',
    title: 'Plain text',
    subtitle: 'No highlight',
    family: 'other',
    tone: 'accent',
  },
} satisfies Record<(typeof BUILTIN_EDITOR_LANGUAGES)[number], LanguageMeta>;

/** Interview / collab editor language lane (fixed set). */
export const COLLAB_LANGUAGES: readonly LanguageMeta[] = [
  CATALOG.javascript!,
  CATALOG.typescript!,
  CATALOG.python!,
  CATALOG.go!,
  CATALOG.java!,
  CATALOG.cpp!,
];

export function resolveLanguageMeta(lang?: string | null): LanguageMeta {
  const id = normalizeRunLang(lang ?? undefined) || 'text';
  const known = hasOwn(CATALOG, id) ? CATALOG[id as keyof typeof CATALOG] : undefined;
  if (known) return known;
  const custom = getInstalledLanguageAdapter(lang ?? id);
  if (custom) {
    return {
      id: custom.id,
      short:
        custom.short?.trim() ||
        custom.fileExtension.replace(/^\./, '').toUpperCase().slice(0, 4) ||
        custom.id.slice(0, 4).toUpperCase(),
      title: custom.label,
      subtitle: custom.subtitle?.trim() || 'Plugin adapter',
      family: custom.family ?? 'other',
      tone: custom.tone ?? 'accent',
    };
  }
  const short = (lang?.trim() || 'txt').slice(0, 4);
  return {
    id,
    short: short.toUpperCase(),
    title: short.toUpperCase(),
    subtitle: 'Custom',
    family: 'other',
    tone: 'accent',
  };
}

export interface LanguageGroup {
  readonly family: LanguageFamilyMeta;
  readonly langs: readonly LanguageMeta[];
}

/** Group language metas by family, preserving catalog family order. */
export function groupLanguages(langs: readonly LanguageMeta[]): LanguageGroup[] {
  const byFamily = new Map<LangFamily, LanguageMeta[]>();
  for (const lang of langs) {
    const bucket = byFamily.get(lang.family) ?? [];
    bucket.push(lang);
    byFamily.set(lang.family, bucket);
  }
  return LANGUAGE_FAMILIES.flatMap((family) => {
    const items = byFamily.get(family.id);
    if (!items?.length) return [];
    return [{ family, langs: items }];
  });
}

const BUILTIN_LINE_COMMENTS: Readonly<Record<string, string>> = {
  python: '#',
  ruby: '#',
  javascript: '//',
  typescript: '//',
  go: '//',
  java: '//',
  cpp: '//',
  c: '//',
  rust: '//',
  kotlin: '//',
  csharp: '//',
  swift: '//',
};

/** Single-line comment prefix for built-in and extension languages. */
export function resolveLanguageCommentPrefix(lang?: string | null): string {
  const id = normalizeRunLang(lang ?? undefined);
  if (id && hasOwn(BUILTIN_LINE_COMMENTS, id)) {
    return BUILTIN_LINE_COMMENTS[id]!;
  }
  const custom = lang ? getInstalledLanguageAdapter(lang) : undefined;
  return custom?.lineComment ?? '//';
}

/** Optional starter snippet declared by an extension language adapter. */
export function resolveLanguageStarterTemplate(lang?: string | null): string | null {
  if (!lang) return null;
  return getInstalledLanguageAdapter(lang)?.starterTemplate ?? null;
}

/** True when the pack owning language `id` (if any) is enabled under current site flags. */
export function isExtensionLanguageEnabled(
  id: string,
  runtime: AppRuntime = currentAppRuntime(),
): boolean {
  return isInstalledLanguageEnabled(id, createSiteExtensionFlags(runtime).isFlagEnabled);
}

/** All built-in editor language metas, plus those of extension modules that are on. */
export function getAllEditorLanguageMetas(
  runtime: AppRuntime = currentAppRuntime(),
): LanguageMeta[] {
  return [
    ...Object.values(CATALOG),
    ...installedLanguageAdapters
      .filter((adapter) => isExtensionLanguageEnabled(adapter.id, runtime))
      .map((adapter) => resolveLanguageMeta(adapter.id)),
  ];
}
