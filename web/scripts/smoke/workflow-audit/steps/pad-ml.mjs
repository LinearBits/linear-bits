import { FREE_PRACTICE_ITEM_IDS } from '../../../../src/lib/freePracticeContract.ts';
import {
  catalogTitleMap,
  hasDeterministicRecommendations,
  hasGroundedSimilarItems,
  hasRetiredEchoes,
  listField,
} from '../../learnWorkflowAudit.lib.mjs';

/**
 * Prove the Pad learning surfaces answer with the shipped contracts.
 *
 * Recommendations come from the deterministic ranker, echoes answer with the
 * retired-capability body, and every similar-item neighbour is grounded
 * against the live catalog. It needs `seed` because the recommendation check
 * looks for the due review that step writes.
 */
export const step = {
  id: 'pad-ml',
  label: 'Pad recommendations, retired echoes, and grounded similar items through Pad API',
  needs: ['seed'],
  async run(ctx) {
    await verifyPadMLThroughPadAPI(ctx);
    return 'deterministic rank, retired echoes, and embedded neighbors';
  },
};

async function verifyPadMLThroughPadAPI({ apiRequest, config, delay }) {
  await apiRequest('free', '/api/learning/recommendations', { expected: 402 });
  const recommendationsDeadline = Date.now() + config.timeoutMs;
  let recommendations;
  do {
    recommendations = await apiRequest('pro', '/api/learning/recommendations');
    if (
      hasDeterministicRecommendations(recommendations.body) &&
      listField(recommendations.body, 'recommendations').some(
        (row) => row.itemId === 'binary-search',
      )
    ) {
      break;
    }
    const remainingMs = recommendationsDeadline - Date.now();
    if (remainingMs <= 0) break;
    await delay(Math.min(1000, remainingMs));
  } while (Date.now() < recommendationsDeadline);
  if (
    !hasDeterministicRecommendations(recommendations.body) ||
    !listField(recommendations.body, 'recommendations').some(
      (row) => row.itemId === 'binary-search',
    )
  ) {
    throw new Error(
      `Pad recommendations did not rank the seeded due review deterministically (policy=${recommendations.body?.policyVersion ?? 'missing'})`,
    );
  }

  const echoRequest = {
    method: 'POST',
    body: {
      code: 'function binarySearch(nums: number[], target: number) { let left = 0; let right = nums.length - 1; while (left <= right) { const mid = Math.floor((left + right) / 2); if (nums[mid] === target) return mid; if (nums[mid] < target) left = mid + 1; else right = mid - 1; } return -1; }',
      lang: 'typescript',
      topK: 4,
    },
  };
  await apiRequest('free', '/api/learning/echoes', { ...echoRequest, expected: 402 });
  const echoes = await apiRequest('pro', '/api/learning/echoes', echoRequest);
  if (!hasRetiredEchoes(echoes.body)) {
    throw new Error(
      `Pad echoes did not answer with the retired-capability body (source=${echoes.body?.source ?? 'missing'}, policy=${echoes.body?.policyVersion ?? 'missing'})`,
    );
  }

  const catalog = await apiRequest('free', '/api/content/catalog');
  const catalogTitles = catalogTitleMap(catalog.body);
  const placeholderTitle = [...catalogTitles].find(([itemId, title]) => itemId === title);
  if (!catalogTitles.size || placeholderTitle) {
    throw new Error(
      `Pad catalog titles are missing or placeholder-valued${placeholderTitle ? ` (${placeholderTitle[0]})` : ''}`,
    );
  }
  const deadline = Date.now() + config.timeoutMs;
  do {
    for (const itemId of FREE_PRACTICE_ITEM_IDS) {
      const similar = await apiRequest(
        'free',
        `/api/learning/similar?itemId=${encodeURIComponent(itemId)}&limit=4`,
      );
      if (!listField(similar.body, 'items').length) continue;
      if (!hasGroundedSimilarItems(similar.body, itemId, catalogTitles)) {
        throw new Error(`${itemId} similar response contained an ungrounded or malformed neighbor`);
      }
      return;
    }
    await delay(250);
  } while (Date.now() < deadline);
  throw new Error(
    'Pad similar API produced no grounded Free neighbor before the embedding deadline',
  );
}
