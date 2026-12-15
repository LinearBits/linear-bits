import { beforeEach, describe, expect, it, vi } from 'vitest';
import { platformAuthRequest } from '@linearbits/shared/api/client';
import { lessonMediaFormat, uploadLessonMedia } from './lessonMediaApi';

vi.mock('@linearbits/shared/api/client', () => ({ platformAuthRequest: vi.fn() }));

describe('lesson media upload', () => {
  beforeEach(() => vi.clearAllMocks());

  it('rejects mismatched types and oversized files before upload', async () => {
    expect(() => lessonMediaFormat(new File(['x'], 'movie.mp4', { type: 'text/html' }))).toThrow();
    const huge = new File(['x'], 'movie.mp4', { type: 'video/mp4' });
    Object.defineProperty(huge, 'size', { value: 51 * 1024 * 1024 });
    await expect(uploadLessonMedia(huge)).rejects.toThrow('at most 50 MB');
    expect(platformAuthRequest).not.toHaveBeenCalled();
  });

  it('uploads with a long deadline and accepts only the portable media response', async () => {
    const src = '/uploads/public/11111111-1111-4111-8111-111111111111.mp4';
    vi.mocked(platformAuthRequest).mockResolvedValueOnce({
      ok: true,
      status: 201,
      data: { media: { src, mime: 'video/mp4', bytes: 5 } },
    });
    const file = new File(['video'], 'demo.mp4', { type: 'video/mp4' });
    await expect(uploadLessonMedia(file)).resolves.toEqual({ src, mediaType: 'video' });
    expect(platformAuthRequest).toHaveBeenCalledWith(
      '/api/admin/lesson-media?name=demo.mp4',
      { method: 'POST', body: file, headers: { 'Content-Type': 'video/mp4' } },
      300_000,
    );

    vi.mocked(platformAuthRequest).mockResolvedValueOnce({
      ok: true,
      status: 201,
      data: { media: { src: 'javascript:alert(1)', mime: 'video/mp4', bytes: 5 } },
    });
    await expect(uploadLessonMedia(file)).rejects.toThrow('invalid upload');
  });
});
