import assert from 'node:assert/strict';
import test from 'node:test';
import { expectedScheduledRequests, loadProfile, profileNames } from './profiles.mjs';

test('all committed profiles have bounded positive stages and thresholds', () => {
  for (const name of profileNames) {
    const profile = loadProfile(name);
    assert.ok(profile.stages.length >= 2);
    assert.ok(profile.accounts >= Math.min(...profile.stages.map((stage) => stage.vus)));
    assert.ok(profile.stages.every((stage) => stage.durationMs >= 1000 && stage.vus > 0 && stage.rps > 0));
    assert.ok(profile.stages.filter((stage) => stage.synchronized).every((stage) => stage.vus === stage.rps));
    assert.ok(profile.thresholds.minimumHttpSamples > 0);
    assert.ok(profile.thresholds.minimumWriteSamples > 0);
    assert.ok(profile.thresholds.minimumHealthSamples > 0);
    assert.ok(profile.thresholds.minimumRelaySamples > 0);
    assert.ok(expectedScheduledRequests(profile) > 0);
    assert.equal(profile.canonical, true);
  }
});

test('canonical stress schedule has an exact committed arrival count', () => {
  assert.equal(expectedScheduledRequests(loadProfile('stress')), 8880);
});

test('duration scaling is explicit and bounded', () => {
  const scaled = loadProfile('stress', 0.1);
  assert.equal(scaled.canonical, false);
  assert.equal(scaled.stages[0].durationMs, 2000);
  assert.throws(() => loadProfile('missing'));
  assert.throws(() => loadProfile('smoke', 0.001));
});
