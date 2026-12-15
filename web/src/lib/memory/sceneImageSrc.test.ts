import { describe, expect, it } from 'vitest';
import { resolveSceneImageSrc } from './sceneImageSrc';

describe('resolveSceneImageSrc', () => {
  it('returns empty string when src is falsy or undefined', () => {
    expect(resolveSceneImageSrc(undefined)).toBe('');
    expect(resolveSceneImageSrc(null)).toBe('');
    expect(resolveSceneImageSrc('')).toBe('');
  });

  it('resolves uploaded scene images via apiUrl', () => {
    const src = '/api/learn/scene-images/test-123.webp';
    expect(resolveSceneImageSrc(src)).toContain('/api/learn/scene-images/test-123.webp');
  });

  it('resolves catalog paths', () => {
    const src = '/catalog/memory-rooms/room-1.webp';
    expect(resolveSceneImageSrc(src)).toContain('/catalog/memory-rooms/room-1.webp');
  });
});
