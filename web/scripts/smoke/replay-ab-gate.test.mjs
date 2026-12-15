import assert from 'node:assert/strict';
import test from 'node:test';

import {
  assessReplayAb,
  isRecorderAssetUrl,
  summarizeReplayArm,
} from '../lib/replay-ab-gate-contract.mjs';

function arm({ heap = [20, 21, 22], recorderResponses = 1, task = 10 } = {}) {
  return {
    samples: heap.map((heapMiB, cycle) => ({ cycle, heapMiB })),
    recorderResponses,
    taskDurationSeconds: task,
  };
}

test('uses the final three post-GC samples for the steady heap comparison', () => {
  const summary = summarizeReplayArm(arm({ heap: [10, 100, 20, 22, 21] }));
  assert.equal(summary.steadyHeapMiB, 21);
  assert.equal(summary.peakPostGcHeapMiB, 100);
  assert.equal(summary.retainedHeapDeltaMiB, 11);
});

test('accepts replay overhead at both limits', () => {
  const result = assessReplayAb(
    arm({ heap: [30, 35, 35], task: 11 }),
    arm({ heap: [20, 20, 20], recorderResponses: 0, task: 10 }),
  );
  assert.equal(result.passed, true);
  assert.equal(result.thresholdExceeded, false);
});

test('recommends removing heavy surfaces when task overhead exceeds ten percent', () => {
  const result = assessReplayAb(arm({ task: 11.01 }), arm({ recorderResponses: 0, task: 10 }));
  assert.equal(result.passed, false);
  assert.equal(result.thresholdChecks.taskTime, false);
  assert.match(result.recommendation, /Memory Rooms/);
});

test('recommends removing heavy surfaces when steady post-GC heap adds over 15 MiB', () => {
  const result = assessReplayAb(
    arm({ heap: [35.01, 35.01, 35.01] }),
    arm({ heap: [20, 20, 20], recorderResponses: 0 }),
  );
  assert.equal(result.passed, false);
  assert.equal(result.thresholdChecks.heap, false);
  assert.ok(result.addedHeapMiB > 15);
});

test('fails as inconclusive when the enabled recorder asset was not observed', () => {
  const result = assessReplayAb(arm({ recorderResponses: 0 }), arm({ recorderResponses: 0 }));
  assert.equal(result.passed, false);
  assert.equal(result.valid, false);
  assert.equal(result.thresholdExceeded, false);
  assert.match(result.recommendation, /not observed/);
});

test('matches only PostHog recorder script assets', () => {
  assert.equal(isRecorderAssetUrl('https://assets.example/static/recorder.js?v=1'), true);
  assert.equal(isRecorderAssetUrl('https://assets.example/static/recorder-v2.js'), true);
  assert.equal(isRecorderAssetUrl('https://app.example/assets/audioRecorder.js'), false);
  assert.equal(isRecorderAssetUrl('not a url'), false);
});
