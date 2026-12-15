import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { listCurated } from '@linear-anim/animations/authoring';
import { importedPlugins } from '@linear-anim/animations/src/imported/index';
import { prepPlugins } from '@linear-anim/animations/src/imported/prep';
import { PREP_DATA } from '@linear-anim/animations/src/imported/prepManifest';
import type { ProblemPlugin } from '@/core/types';
import { staticCatalog } from '@/content/staticCatalog';

type GroupName = 'curated' | 'imported' | 'prep';

interface RegisteredPlugin {
  group: GroupName;
  plugin: ProblemPlugin<any, any>;
}

const PLUGIN_GROUPS: readonly {
  group: GroupName;
  plugins: readonly ProblemPlugin<any, any>[];
}[] = [
  { group: 'curated', plugins: listCurated() },
  { group: 'imported', plugins: importedPlugins },
  { group: 'prep', plugins: prepPlugins },
];
function registeredPluginsById(): Map<string, RegisteredPlugin[]> {
  const byId = new Map<string, RegisteredPlugin[]>();
  for (const { group, plugins } of PLUGIN_GROUPS) {
    if (!Array.isArray(plugins)) {
      throw new TypeError(`plugin group '${group}' did not load an array`);
    }
    for (const plugin of plugins) {
      const entries = byId.get(plugin.meta.id) ?? [];
      entries.push({ group, plugin });
      byId.set(plugin.meta.id, entries);
    }
  }
  return byId;
}

function isNonblank(value: string | undefined): boolean {
  return Boolean(value?.trim());
}

function hasCompleteBigOBound(value: string | undefined): boolean {
  const text = value?.trim() ?? '';
  const start = text.indexOf('O(');
  if (start < 0) return false;

  let depth = 0;
  for (let index = start + 1; index < text.length; index += 1) {
    const char = text[index];
    if (char === '(') depth += 1;
    if (char !== ')') continue;
    depth -= 1;
    if (depth === 0) {
      const body = text.slice(start + 2, index).trim();
      return body.length > 0 && !/^(?:[-—?]|unknown|n\/a)$/i.test(body);
    }
  }
  return false;
}

// The problem catalog lives in the ../linear-memory-language-oss checkout beside linear-bits.
const designedProblems = new URL(
  '../../../../linear-memory-language-oss/catalog/designed/problems/problems.json',
  import.meta.url,
);

describe('problem metadata integrity (live)', () => {
  it.skipIf(!existsSync(designedProblems))(
    'keeps the 30 Design prep contracts aligned with the catalog',
    () => {
      const catalog = JSON.parse(readFileSync(designedProblems, 'utf8')) as {
        id: string;
        difficulty: string;
        course?: { id: string };
        brief?: { statements: string[]; recipe: string };
        summary: string;
        pattern: string;
        timeComplexity: string;
        spaceComplexity: string;
        referenceSolution?: { text: string };
      }[];
      const design = catalog.filter((item) => item.course?.id === 'design');
      const prepById = new Map(PREP_DATA.map((item) => [item.id, item]));
      const mismatches = design.flatMap((item) => {
        const prepId = item.id === 'lru-cache-core' ? 'prep-design-lru-cache' : item.id;
        const prep = prepById.get(prepId);
        if (!prep) return [`${item.id}: missing prep plugin`];
        const fields: [string, string | undefined, string | undefined][] = [
          ['difficulty', item.difficulty, prep.difficulty],
          ['ask', item.brief?.statements[0], prep.ask],
          ['summary', item.summary, prep.visual],
          ['pattern', item.pattern, prep.pattern],
          ['recipe', item.brief?.recipe, prep.memorize],
          ['time', item.timeComplexity, prep.time],
          ['space', item.spaceComplexity, prep.space],
          ['Go reference', item.referenceSolution?.text, prep.code],
        ];
        return fields
          .filter(([, expected, actual]) => expected !== actual)
          .map(([field]) => `${item.id}: ${field}`);
      });

      expect(design).toHaveLength(30);
      expect(mismatches).toEqual([]);
    },
  );

  it('keeps catalog problem bindings and plugin registries in sync', () => {
    const failures: string[] = [];
    const byId = registeredPluginsById();

    for (const item of staticCatalog.items) {
      if (item.kind !== 'problem') continue;
      if (!isNonblank(item.pluginId)) {
        failures.push(`catalog item '${item.id}': missing pluginId`);
        continue;
      }
      const matches = byId.get(item.pluginId!);
      if (!matches?.length) {
        failures.push(`catalog item '${item.id}': unknown plugin '${item.pluginId}'`);
      } else if (matches.length > 1) {
        failures.push(
          `catalog item '${item.id}': plugin '${item.pluginId}' appears in ${matches
            .map(({ group }) => group)
            .join(', ')}`,
        );
      }
    }

    expect(failures).toEqual([]);
  });

  it('requires complete learner-facing metadata for every catalog-bound plugin', () => {
    const failures: string[] = [];
    const byId = registeredPluginsById();
    const boundIds = new Set(
      staticCatalog.items
        .filter((item) => item.kind === 'problem' && isNonblank(item.pluginId))
        .map((item) => item.pluginId!),
    );

    for (const id of [...boundIds].sort()) {
      const entry = byId.get(id)?.[0];
      if (!entry) continue;
      const { group, plugin } = entry;
      const { meta } = plugin;
      const missing: string[] = [];

      if (!isNonblank(meta.title)) missing.push('title');
      if (!isNonblank(meta.summary)) missing.push('summary');
      if (!meta.tags.length || meta.tags.some((tag) => !tag.trim())) missing.push('tags');
      if (!isNonblank(meta.timeComplexity)) missing.push('timeComplexity');
      if (!isNonblank(meta.spaceComplexity)) missing.push('spaceComplexity');
      if (isNonblank(meta.timeComplexity) && !hasCompleteBigOBound(meta.timeComplexity)) {
        missing.push('valid timeComplexity');
      }
      if (isNonblank(meta.spaceComplexity) && !hasCompleteBigOBound(meta.spaceComplexity)) {
        missing.push('valid spaceComplexity');
      }
      if (missing.length) {
        failures.push(`plugin '${id}' [${group}]: missing ${missing.join(', ')}`);
      }
    }

    expect(failures).toEqual([]);
  });
});
