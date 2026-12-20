import assert from 'node:assert/strict';
import { recordBoundedFrames } from '@linear-anim/runtime/core/recordFrames';
import { installedPluginPacks } from '@/lib/extensions/installedPackContent';

let recorded = 0;
for (const pack of installedPluginPacks) {
  for (const entry of pack.problems ?? []) {
    const plugin = await entry.load();
    const sample = plugin.inputs[0];
    assert.equal(plugin.meta.id, entry.meta.id);
    assert.ok(sample, `${entry.meta.id}: missing replay sample`);
    assert.ok(
      recordBoundedFrames(plugin, sample.value).length >= 2,
      `${entry.meta.id}: missing replay transitions`,
    );
    recorded++;
  }
}
assert.ok(recorded > 0, 'no course replays registered');
console.log(`Recorded ${recorded} course-pack practice animations`);
