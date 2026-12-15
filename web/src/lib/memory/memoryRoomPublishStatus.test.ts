import { describe, expect, it } from 'vitest';
import {
  isMemoryRoomPublishStatus,
  memoryRoomHiddenFor,
  memoryRoomHiddenFromOverride,
  validateMemoryRoomReason,
} from './memoryRoomPublishStatus';

describe('memoryRoomPublishStatus', () => {
  it('hides every status except published', () => {
    expect(memoryRoomHiddenFor('published')).toBe(false);
    expect(memoryRoomHiddenFor('in_review')).toBe(true);
    expect(memoryRoomHiddenFor('unpublished')).toBe(true);
  });

  it('lets publishStatus win over a disagreeing hidden flag', () => {
    expect(memoryRoomHiddenFromOverride({ publishStatus: 'unpublished', hidden: false })).toBe(
      true,
    );
    expect(memoryRoomHiddenFromOverride({ publishStatus: 'published', hidden: true })).toBe(false);
    expect(memoryRoomHiddenFromOverride({ hidden: true })).toBe(true);
    expect(memoryRoomHiddenFromOverride({ hidden: false })).toBe(false);
  });

  it('hides a row whose publishStatus this build does not know', () => {
    expect(memoryRoomHiddenFromOverride({ publishStatus: 'archived', hidden: false })).toBe(true);
  });

  it('rejects statuses this build does not know', () => {
    expect(isMemoryRoomPublishStatus('published')).toBe(true);
    expect(isMemoryRoomPublishStatus('archived')).toBe(false);
    expect(isMemoryRoomPublishStatus(null)).toBe(false);
  });

  it('requires a 3-500 character reason', () => {
    expect(validateMemoryRoomReason('ab')).toBe('Reason must be 3-500 characters.');
    expect(validateMemoryRoomReason(' okay ')).toBe('');
    expect(validateMemoryRoomReason('x'.repeat(501))).toBe('Reason must be 3-500 characters.');
  });
});
