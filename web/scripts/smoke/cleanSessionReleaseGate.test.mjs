import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isProductionLinearPadOrigin,
  isSignedInSession,
  localReadingContains,
  serverReadsContain,
} from './cleanSessionReleaseGate.lib.mjs';

test('production origin acknowledgement is exact', () => {
  assert.equal(isProductionLinearPadOrigin('https://linearbits.com/learn'), true);
  assert.equal(isProductionLinearPadOrigin('https://linearpad.linearbits.com/learn'), false);
  assert.equal(isProductionLinearPadOrigin('https://preview.linearbits.com'), false);
  assert.equal(isProductionLinearPadOrigin('not a url'), false);
});

test('signed-in session rejects anonymous and missing identities', () => {
  assert.equal(isSignedInSession({ id: 'learner-1', is_anonymous: false }), true);
  assert.equal(isSignedInSession({ id: 'guest-1', is_anonymous: true }), false);
  assert.equal(isSignedInSession({}), false);
});

test('local and server read evidence require the selected lesson', () => {
  assert.equal(
    localReadingContains(JSON.stringify({ readings: { 'lesson-a': 123 } }), 'lesson-a'),
    true,
  );
  assert.equal(localReadingContains('{broken', 'lesson-a'), false);
  assert.equal(serverReadsContain({ reads: [{ itemId: 'lesson-a' }] }, 'lesson-a'), true);
  assert.equal(serverReadsContain({ reads: [{ itemId: 'lesson-b' }] }, 'lesson-a'), false);
});
