import { randomUUID } from 'node:crypto';
import { FREE_PRACTICE_ITEM_IDS } from '../../../../src/lib/freePracticeContract.ts';
import {
  buildDueReviewFixture,
  hasCleanupOwnedLearnerState,
  listField,
  WORKFLOW_READ_ITEM_ID,
} from '../../learnWorkflowAudit.lib.mjs';

const LESSON_CARD =
  '[data-testid="course-syllabus"] button[aria-label^="Fixed-size windows: slide the running total, Lesson,"]';
const LESSON_READ_BUTTON = 'button.lesson-topbar__complete';

/**
 * Verify Free save boundaries and seed Pro learner state for the cold-browser check.
 *
 * Every row this writes is recorded on `ctx.mutable` so the entrypoint's
 * cleanup can delete it even when a later step throws. It refuses to run
 * against a profile that already holds cleanup-owned state, because a rerun
 * that inherited the previous run's note could not tell "persisted correctly"
 * from "never deleted".
 */
export const step = {
  id: 'seed',
  label: 'Free save boundaries, Pro course reading, and learner-state mutations',
  needs: ['identities'],
  async run(ctx) {
    if (ctx.identities?.pro?.is_test !== true) {
      throw new Error('Pro learner workflow requires a disposable test profile');
    }
    await seedLearnerWorkflow(ctx);
    return 'course lesson read in browser and disposable learner state written';
  },
};

async function seedLearnerWorkflow(ctx) {
  const { apiRequest, mutable, noteMarker } = ctx;
  // Reading back saved learning stays open after a plan lapses; saving is the Pro benefit.
  const savedLearning = ['/api/notes', '/api/reads', '/api/reviews', '/api/progress'];
  await Promise.all([
    ...savedLearning.map((path) => apiRequest('free', path)),
    ...savedLearning.map((path) =>
      apiRequest('free', path, { method: 'PUT', body: {}, expected: 402 }),
    ),
    apiRequest('free', '/api/prep-plans', { expected: 402 }),
  ]);
  const initial = {
    notes: await apiRequest('pro', '/api/notes'),
    reads: await apiRequest('pro', '/api/reads'),
    reviews: await apiRequest('pro', '/api/reviews'),
  };
  if (hasCleanupOwnedLearnerState(initial)) {
    throw new Error('disposable Pro profile already contains cleanup-owned workflow state');
  }
  await completeCourseLesson(ctx);
  const now = new Date().toISOString();
  await apiRequest('pro', '/api/notes', {
    method: 'PUT',
    body: { notes: [{ itemId: 'binary-search', kind: 'note', body: noteMarker, updatedAt: now }] },
  });
  mutable.noteWritten = true;
  await apiRequest('pro', '/api/progress', {
    method: 'PUT',
    body: {
      problems: [
        {
          problemId: 'binary-search',
          attempts: 1,
          correct: 1,
          streak: 1,
          bestStreak: 1,
          mastered: false,
          lastAttemptAt: now,
          updatedAt: now,
        },
      ],
    },
  });
  await apiRequest('pro', '/api/progress/attempts', {
    method: 'POST',
    body: {
      attempts: ['quiz', 'reassemble', 'recall'].map((kind, index) => ({
        id: randomUUID(),
        problemId: 'binary-search',
        kind,
        correct: index !== 0,
        detail: { source: 'learn-workflow-audit' },
        createdAt: now,
      })),
    },
  });
  const reviewFixture = buildDueReviewFixture(
    'binary-search',
    listField(initial.reviews.body, 'cards').find((card) => card.problemId === 'binary-search'),
    now,
  );
  const seededReviews = await apiRequest('pro', '/api/reviews', {
    method: 'PUT',
    body: { cards: [reviewFixture] },
  });
  const seededReview = listField(seededReviews.body, 'cards').find(
    (card) => card.problemId === reviewFixture.problemId,
  );
  if (
    seededReview?.reps !== reviewFixture.reps ||
    !Number.isFinite(Date.parse(seededReview?.due)) ||
    Date.parse(seededReview.due) > Date.now()
  ) {
    throw new Error('Pro review fixture did not persist an advanced, due schedule');
  }
  const plan = await apiRequest('pro', '/api/prep-plans', {
    method: 'POST',
    body: {
      origin: 'template',
      sourceTemplateId: 'free-practice',
      itemIds: FREE_PRACTICE_ITEM_IDS.slice(0, 2),
    },
  });
  mutable.planId = plan.body?.id;
  if (!mutable.planId || !Array.isArray(plan.body.items) || plan.body.items.length !== 2) {
    throw new Error('Pro practice plan create returned an incomplete plan');
  }
  await apiRequest('pro', `/api/prep-plans/${encodeURIComponent(mutable.planId)}`, {
    method: 'PUT',
    body: { completedItems: [plan.body.items[0].itemId] },
  });
}

async function completeCourseLesson({
  apiRequest,
  clickBrowser,
  config,
  delay,
  installCredential,
  mutable,
  navigateAndAssert,
  waitForBrowser,
  withAuditedBrowser,
}) {
  await withAuditedBrowser(async (browser, network) => {
    await installCredential(browser, config.credentials.pro);
    const openCard = `${LESSON_CARD}:not([aria-disabled="true"])`;
    await navigateAndAssert(browser, '/learn/map/arrays?chapter=sliding-window', {
      selector: openCard,
    });
    await clickBrowser(browser, openCard);
    await waitForBrowser(
      browser,
      'first window lesson opened from course syllabus',
      `({ ready: new URLSearchParams(location.search).get('item') === ${JSON.stringify(WORKFLOW_READ_ITEM_ID)} &&
          Boolean(document.querySelector('${LESSON_READ_BUTTON}[aria-pressed="false"]')) })`,
    );

    mutable.readWritten = true;
    await clickBrowser(browser, LESSON_READ_BUTTON);
    await waitForBrowser(
      browser,
      'read control selected',
      `({ ready: Boolean(document.querySelector('${LESSON_READ_BUTTON}[aria-pressed="true"]')) })`,
    );

    const deadline = Date.now() + config.timeoutMs;
    do {
      const { body } = await apiRequest('pro', '/api/reads');
      if (listField(body, 'reads').some((row) => row.itemId === WORKFLOW_READ_ITEM_ID)) {
        await network.drainAndAssert('Pro course reading saved');
        return;
      }
      await delay(250);
    } while (Date.now() < deadline);
    throw new Error('marking the course lesson read did not persist to the API');
  });
}
