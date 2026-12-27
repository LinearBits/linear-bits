import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { PLAN_TEMPLATES } from '@/surfaces/learning/learn/plans/data/planTemplates';
import { RUBRIC_TEMPLATES } from '@/surfaces/career/interview/console/logic/rubricTemplates';
import { BUILTIN_TEMPLATES } from '@/surfaces/career/interview/console/consoleTemplates';
import { MEMORY_SCENE_TEMPLATES } from '@/surfaces/learning/panels/problem/MemorySceneCardCreator';
import { CERTIFICATION_RULES } from '@/store/persistence/certifications';
import { TIMER_TEMPLATES } from '@/surfaces/career/interview/toolkit/timer/timerTemplates';
import { RETRO_TEMPLATES } from '@/surfaces/career/interview/toolkit/retro/retroTemplates';
import { POLL_TEMPLATES } from '@/surfaces/career/interview/toolkit/polls/pollTemplates';
import {
  AGENDA_TEMPLATES,
  OBJECTIVE_TEMPLATES,
} from '@/surfaces/career/interview/console/panels/prep/prepTemplates';
import { STUDY_PLAN_TEMPLATES } from '@/surfaces/career/interview/study/studyPlanTemplates';
import { BOARD_PRESETS } from '@/surfaces/career/interview/board/ideaBoardPresets';
import { EVENT_TYPE_TEMPLATES } from '@/surfaces/career/calendly/templates/eventTypeTemplates';
import { INVITE_TEMPLATES } from '@/surfaces/career/calendly/share/inviteTemplates';
import { ARTICLE_TEMPLATES } from '@/surfaces/learning/article-studio/articleStarterTemplates';
import { SCRATCH_LIBRARY } from '@/surfaces/learning/learn/scratch/templates/scratchLibrary';
import { COACH_PROMPTS } from '@/surfaces/learning/learn/ai/prompts/coachPrompts';
import { MEMORY_ALPHABET_TEMPLATES } from '@/surfaces/learning/learn/memory-alphabet/memoryAlphabetTemplates';
import {
  PRODUCT_UPDATE_LIBRARY,
  PRODUCT_UPDATE_STARTERS,
} from '../analytics/productUpdateTemplates';
import { READY_REPLIES } from '../feedback/savedReplyTemplates';
import { PAGE_TEMPLATES } from '../pages/pageTemplates';
import { IN_APP_TEMPLATE_GROUPS, findInAppTemplateGroup } from './inAppTemplates';

/**
 * The registry describes these groups instead of importing them, so that the
 * admin bundle does not swallow the interview studio's storage layer and a
 * React canvas component for the sake of a few counts. This file is the price of
 * that choice: every id and count is pinned to the real module here, so a
 * template added, renamed, or removed fails CI rather than leaving an operator
 * reading a registry that is a version behind.
 */

const sources = {
  'plan-templates': PLAN_TEMPLATES.map((t) => t.id),
  'rubric-templates': RUBRIC_TEMPLATES.map((t) => t.id),
  'console-templates': BUILTIN_TEMPLATES.map((t) => t.id),
  'memory-scene-templates': MEMORY_SCENE_TEMPLATES.map((t) => t.id),
  'certificate-templates': CERTIFICATION_RULES.map((t) => t.id),
  'interview-objectives': OBJECTIVE_TEMPLATES.map((t) => t.id),
  'interview-agendas': AGENDA_TEMPLATES.map((t) => t.id),
  'interview-timers': TIMER_TEMPLATES.map((t) => t.id),
  'interview-retros': RETRO_TEMPLATES.map((t) => t.id),
  'interview-polls': POLL_TEMPLATES.map((t) => t.id),
  'study-plans': STUDY_PLAN_TEMPLATES.map((t) => t.id),
  'idea-boards': BOARD_PRESETS.map((t) => t.id),
  'event-types': EVENT_TYPE_TEMPLATES.map((t) => t.id),
  'booking-invites': INVITE_TEMPLATES.map((t) => t.id),
  'article-structures': ARTICLE_TEMPLATES.map((t) => t.id),
  'scratch-pads': SCRATCH_LIBRARY.map((t) => t.id),
  'coach-prompts': COACH_PROMPTS.map((t) => t.id),
  'saved-replies': READY_REPLIES.map((t) => t.id),
  'page-templates': PAGE_TEMPLATES.map((t) => t.id),
  'memory-alphabet': MEMORY_ALPHABET_TEMPLATES.map((t) => t.id),
  'product-updates': [...PRODUCT_UPDATE_STARTERS, ...PRODUCT_UPDATE_LIBRARY].map((t) => t.id),
} as const;

// Resolved from this file, not process.cwd(): the paths are package-root
// relative, and a vitest invocation from the repo root would otherwise
// make every one of these pass vacuously by pointing at nothing.
const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../../..');

const generators = IN_APP_TEMPLATE_GROUPS.filter((group) => group.generator);
const authored = IN_APP_TEMPLATE_GROUPS.filter((group) => !group.generator);

describe('in-app template registry', () => {
  it('links to the plan editor and omits an editor for compiled scene starters', () => {
    expect(findInAppTemplateGroup('plan-templates')?.editorPath).toBe(
      '/admin/content?section=plans',
    );
    expect(findInAppTemplateGroup('memory-scene-templates')?.editorPath).toBeNull();
  });

  it('describes every group exactly once', () => {
    const ids = IN_APP_TEMPLATE_GROUPS.map((group) => group.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('pins every authored group to a module this test imports', () => {
    expect(new Set(authored.map((group) => group.id))).toEqual(new Set(Object.keys(sources)));
  });

  it.each(Object.entries(sources))('lists the shipped %s in source order', (id, expected) => {
    const group = findInAppTemplateGroup(id);
    expect(group, `no registry entry for ${id}`).toBeDefined();
    expect(group?.entries).toEqual(expected);
    expect(group?.count).toBe(expected.length);
  });

  it('keeps generator groups self-consistent', () => {
    for (const group of IN_APP_TEMPLATE_GROUPS.filter((entry) => entry.generator)) {
      expect(group.entries.length, group.id).toBe(group.count);
      expect(new Set(group.entries).size, group.id).toBe(group.entries.length);
    }
  });

  it('gives an operator something to act on for every group', () => {
    for (const group of IN_APP_TEMPLATE_GROUPS) {
      expect(group.name.trim(), group.id).not.toBe('');
      expect(group.description.trim(), group.id).not.toBe('');
      expect(group.storage.trim(), group.id).not.toBe('');
      expect(group.sourcePath.startsWith('src/'), group.id).toBe(true);
      expect(existsSync(resolve(packageRoot, group.sourcePath)), group.id).toBe(true);
      expect(group.count, group.id).toBe(group.entries.length);
    }
  });

  /**
   * A generator has no array of authored ids to import — its entries are the
   * output kinds it can produce. Pinning it to the source text is weaker than a
   * runtime import but still catches the failure that matters: a kind removed
   * from the code while the registry keeps advertising it.
   */
  it.each(generators.map((group) => [group.id, group] as const))(
    'pins the %s generator to source that still names each output kind',
    (_id, group) => {
      const path = resolve(packageRoot, group.sourcePath);
      expect(existsSync(path), `${group.sourcePath} is gone`).toBe(true);
      const source = statSync(path).isDirectory()
        ? // The builders are split across sibling modules. Read whatever is
          // there rather than a hard-coded list, which would throw a raw ENOENT
          // on a rename instead of reporting the entry it could not find.
          readdirSync(path)
            .filter((file) => file.endsWith('.ts') && !file.endsWith('.test.ts'))
            .map((file) => readFileSync(resolve(path, file), 'utf8'))
            .join('\n')
        : readFileSync(path, 'utf8');
      for (const entry of group.entries) {
        expect(source.includes(entry), `${group.sourcePath} no longer mentions ${entry}`).toBe(
          true,
        );
      }
      expect(group.count).toBe(group.entries.length);
    },
  );

  it('resolves an unknown group to undefined rather than throwing', () => {
    expect(findInAppTemplateGroup('nope')).toBeUndefined();
  });
});
