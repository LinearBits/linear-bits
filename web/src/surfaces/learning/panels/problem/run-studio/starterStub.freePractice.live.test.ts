import { describe, expect, it } from 'vitest';
import { listCurated } from '@linear-anim/animations/authoring';
import { importedPlugins } from '@linear-anim/animations/src/imported/index';
import { prepPlugins } from '@linear-anim/animations/src/imported/prep';
import { authoringCatalog } from '@/plugins/authoringCatalog.testSupport';
import { codeVariants } from '@/domain/learn/codeVariants';
import { FREE_PRACTICE_ITEM_IDS } from '@/lib/freePracticeContract';
import { buildRunnableProgram } from '@/lib/run/runnerHarness';
import {
  filterRunnerVerifiedVariants,
  runnerVariantSupportReady,
} from '@/lib/run/verifiedLanguages';
import { starterStubFor } from './starterStub';

const plugins = [...listCurated(), ...importedPlugins, ...prepPlugins];
const pluginsById = new Map(plugins.map((plugin) => [plugin.meta.id, plugin]));

describe('Free practice recall starters (live)', () => {
  it('keeps Monthly Payment Totals Go types needed by its entrypoint', () => {
    const plugin = pluginsById.get('prep-database-monthly-payment-totals');
    expect(plugin).toBeDefined();
    const go = codeVariants(plugin!).find((variant) => variant.lang === 'go');
    expect(go).toBeDefined();
    const starter = starterStubFor(go!.text, 'go');
    expect(starter).toContain('type Payment struct');
    expect(starter).toContain('type Result struct');
    expect(starter).not.toContain('totals := make(map[string]Result)');
  });

  it('gives every verified variant in the canonical 24 an answer-free starter', async () => {
    await runnerVariantSupportReady();
    const failures: string[] = [];

    for (const itemId of FREE_PRACTICE_ITEM_IDS) {
      const item = authoringCatalog.getItem(itemId);
      const plugin = item?.pluginId ? pluginsById.get(item.pluginId) : undefined;
      if (!item || !plugin) {
        failures.push(`${itemId}: missing authored plugin`);
        continue;
      }
      const verified = filterRunnerVerifiedVariants(itemId, codeVariants(plugin));
      if (!verified.length) {
        failures.push(`${itemId}: no runner-verified variants`);
        continue;
      }
      for (const variant of verified) {
        const starter = starterStubFor(variant.text, variant.lang ?? '');
        if (!starter || !starter.includes('TODO: implement') || starter === variant.text) {
          failures.push(`${itemId}: ${variant.lang ?? 'unknown'}:${variant.file ?? 'unknown'}`);
        }
      }
    }

    expect(failures).toEqual([]);
  });

  it('keeps the contact model needed by the Remove duplicate contacts Java runner', () => {
    const itemId = 'prep-hash-maps-remove-duplicate-contacts';
    const item = authoringCatalog.getItem(itemId);
    const plugin = item?.pluginId ? pluginsById.get(item.pluginId) : undefined;
    const variant = plugin
      ? codeVariants(plugin).find(
          (candidate) =>
            candidate.lang === 'java' && candidate.text.includes('removeDuplicateContacts'),
        )
      : undefined;
    expect(variant).toBeDefined();
    const starter = starterStubFor(variant!.text, 'java');
    expect(starter).toContain('class Contact');
    expect(starter).not.toContain('emailOwner');
    const built = buildRunnableProgram(
      starter,
      'java',
      {
        contacts: [
          { id: 1, emails: ['a@x', 'b@x'] },
          { id: 2, emails: ['b@x'] },
        ],
      },
      itemId,
    );
    expect(built.ok).toBe(true);
    if (!built.ok) throw new Error(built.error);
    expect(built.program.source).toContain('new Solution.Contact(1L');
    expect(built.program.source).not.toContain('java.util.Arrays.asList(null, null)');
  });
});
