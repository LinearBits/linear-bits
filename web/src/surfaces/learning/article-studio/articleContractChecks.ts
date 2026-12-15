import { plural } from '@/lib/utils/plural';
import { articleBody, extractScenesFromBlocks } from './articleSerialization';
import type { Article } from './types';

interface ArticleContractCheck {
  id: 'arc' | 'stops' | 'continuity' | 'interaction' | 'sources';
  label: string;
  ok: boolean;
  detail: string;
}

export interface ArticleContractReport {
  passed: boolean;
  checks: ArticleContractCheck[];
}

/**
 * Evaluates a draft or compiled `Article` against the `AUTHORING.md` contract:
 * 1. Core Question & 1-sentence Big Idea present.
 * 2. 3 to 8 Memory Room stops (each paired with an H2 section).
 * 3. Cover lead appears in a strict majority (>50%) of interior rooms (`cast` or `supportCast`).
 * 4. At least one interior room includes a causal character pair (`supportCast` + `interaction`).
 * 5. At least one primary source is cited.
 */
export function evaluateArticleContract(article: Article): ArticleContractReport {
  const body = articleBody(article);
  const scenes = extractScenesFromBlocks(body.blocks);
  const hasQuestion = article.question.trim().length >= 10 && article.question.trim().endsWith('?');
  const hasBigIdea = article.bigIdea.trim().length >= 15;
  const arcOk = hasQuestion && hasBigIdea;

  const stopCount = scenes.length;
  const stopsOk = stopCount >= 3 && stopCount <= 8;

  const lead = article.cover.lead;
  const leadAppearances = scenes.filter(
    (scene) => scene.cast === lead || scene.supportCast === lead,
  ).length;
  const continuityOk = stopCount > 0 && leadAppearances > stopCount / 2;

  const interactiveRooms = scenes.filter((scene) =>
    Boolean(scene.supportCast && scene.interaction && scene.interaction.trim().length > 5),
  ).length;
  const interactionOk = interactiveRooms >= 1;

  const sourcesCount = body.sources.length;
  const sourcesOk = sourcesCount >= 1;

  const checks: ArticleContractCheck[] = [
    {
      id: 'arc',
      label: 'Core Question & Big Idea',
      ok: arcOk,
      detail: arcOk
        ? 'Question ends with "?" and Big Idea states the core answer.'
        : 'Provide a Core Question ending with "?" and a clear 1-sentence Big Idea.',
    },
    {
      id: 'stops',
      label: '3–8 Memory Room Stops',
      ok: stopsOk,
      detail: `${stopCount} ${stopCount === 1 ? 'room' : 'rooms'} configured (AUTHORING.md requires 3–8 ## stops).`,
    },
    {
      id: 'continuity',
      label: 'Cover Lead Continuity (>50%)',
      ok: continuityOk,
      detail: `Cover lead (${lead}) appears in ${leadAppearances}/${stopCount} ${plural(stopCount, 'room')} (needs >50%).`,
    },
    {
      id: 'interaction',
      label: 'Causal Multi-Character Room',
      ok: interactionOk,
      detail:
        interactiveRooms > 0
          ? `${interactiveRooms} ${interactiveRooms === 1 ? 'room features' : 'rooms feature'} a support cast + physical interaction.`
          : 'Add a supportCast and physical interaction to at least 1 interior room.',
    },
    {
      id: 'sources',
      label: 'Primary Sources Cited',
      ok: sourcesOk,
      detail: `${sourcesCount} ${sourcesCount === 1 ? 'source' : 'sources'} listed.`,
    },
  ];

  return {
    passed: checks.every((check) => check.ok),
    checks,
  };
}
