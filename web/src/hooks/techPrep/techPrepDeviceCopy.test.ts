import { expect, it } from 'vitest';
import { readTechPrepCopy, techPrepCopyKey } from './techPrepDeviceCopy';

it('keeps valid category names when a device copy contains malformed entries', () => {
  const key = techPrepCopyKey('device-copy-test');
  localStorage.setItem(key, JSON.stringify({ profile: { categoryOrder: ['design', null, ''] } }));
  try {
    expect(readTechPrepCopy('device-copy-test').profile.categoryOrder).toEqual(['design']);
  } finally {
    localStorage.removeItem(key);
  }
});
