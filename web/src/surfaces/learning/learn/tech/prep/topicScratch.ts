import type { TechSkillDef } from '@/content/techSkills.data';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { openQuickScratch } from '@/store/learn/quickScratchStore';
import { createScratch, getMultiScratches } from '@/store/persistence/multiScratchStore';
import { toRunnableScratchLang } from '../techPrepModel';

/** Opens a snippet in Quick Scratch, reusing the scratch made for it earlier. */
export function openTopicScratch(
  skill: Pick<TechSkillDef, 'id' | 'name'>,
  example: { readonly title: string; readonly lang: string; readonly code: string },
  runtime: AppRuntime,
): void {
  const codeLang = toRunnableScratchLang(example.lang);
  if (!codeLang) return;
  const tag = `tech:${skill.id}:${example.title}`;
  const existing = getMultiScratches().find((item) => item.tags.includes(tag) && !item.archived);
  const scratch =
    existing ??
    createScratch({
      title: `${skill.name}: ${example.title}`,
      type: 'code',
      codeLang,
      content: example.code,
      tags: ['tech-encyclopedia', skill.id, tag],
    });
  openQuickScratch({ scratchId: scratch.id }, runtime);
}
