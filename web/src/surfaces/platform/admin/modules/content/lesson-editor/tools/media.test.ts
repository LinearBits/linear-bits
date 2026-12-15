/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, waitFor } from '@testing-library/react';
import { apiUrl } from '@linearbits/shared/api/request';
import { LessonMediaTool } from './media';
import { uploadLessonMedia } from '../lessonMediaApi';

vi.mock('../lessonMediaApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lessonMediaApi')>()),
  uploadLessonMedia: vi.fn(),
}));

const src = '/uploads/public/11111111-1111-4111-8111-111111111111.mp4';

describe('LessonMediaTool', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(uploadLessonMedia).mockResolvedValue({ src, mediaType: 'video' });
  });

  it.each(['picker', 'drop', 'paste'] as const)(
    'uploads from %s and previews the API URL',
    async (method) => {
      const tool = new LessonMediaTool({ data: {} });
      const wrapper = tool.render();
      const file = new File(['video'], 'demo.mp4', { type: 'video/mp4' });
      if (method === 'picker') {
        fireEvent.change(wrapper.querySelector('input[type="file"]')!, {
          target: { files: [file] },
        });
      } else if (method === 'drop') {
        fireEvent.drop(wrapper, { dataTransfer: { files: [file] } });
      } else {
        tool.onPaste({ type: 'file', detail: { file } });
      }
      await waitFor(() => expect(uploadLessonMedia).toHaveBeenCalledWith(file));
      await expect(tool.save()).resolves.toMatchObject({ mediaType: 'video', src });
      expect((wrapper.querySelector('video') as HTMLVideoElement).src).toBe(apiUrl(src));
    },
  );

  it('waits for upload before save and surfaces upload failure', async () => {
    let finish!: (value: { src: string; mediaType: 'video' }) => void;
    vi.mocked(uploadLessonMedia).mockImplementationOnce(
      () => new Promise((resolve) => (finish = resolve)),
    );
    const tool = new LessonMediaTool({ data: {} });
    const wrapper = tool.render();
    tool.onPaste({
      type: 'file',
      detail: { file: new File(['video'], 'demo.mp4', { type: 'video/mp4' }) },
    });
    const saving = tool.save();
    finish({ src, mediaType: 'video' });
    await expect(saving).resolves.toMatchObject({ src });

    vi.mocked(uploadLessonMedia).mockRejectedValueOnce(new Error('Storage unavailable'));
    tool.onPaste({
      type: 'file',
      detail: { file: new File(['video'], 'demo.mp4', { type: 'video/mp4' }) },
    });
    await expect(tool.save()).rejects.toThrow('Storage unavailable');
    expect(wrapper.textContent).toContain('Storage unavailable');
    fireEvent.change(wrapper.querySelector('select')!, { target: { value: 'audio' } });
    expect(wrapper.textContent).toContain('Storage unavailable');
  });

  it('keeps the lesson save blocked after failure until the URL is corrected', async () => {
    const guard = vi.fn();
    vi.mocked(uploadLessonMedia).mockRejectedValueOnce(new Error('Storage unavailable'));
    const tool = new LessonMediaTool({ data: {}, config: { onSaveBlockedChange: guard } });
    const wrapper = tool.render();
    tool.onPaste({
      type: 'file',
      detail: { file: new File(['video'], 'demo.mp4', { type: 'video/mp4' }) },
    });
    expect(guard).toHaveBeenCalledWith(tool, true);
    await expect(tool.save()).rejects.toThrow('Storage unavailable');
    expect(guard).not.toHaveBeenCalledWith(tool, false);

    const srcInput = wrapper.querySelectorAll('.le-input')[0] as HTMLInputElement;
    srcInput.value = 'https://cdn.example.com/demo.mp4';
    srcInput.dispatchEvent(new Event('change'));
    expect(guard).toHaveBeenCalledWith(tool, false);
    await expect(tool.save()).resolves.toMatchObject({ src: srcInput.value });
  });

  it('does not silently save a multi-file drop or an insecure URL', async () => {
    const tool = new LessonMediaTool({ data: {} });
    const wrapper = tool.render();
    fireEvent.drop(wrapper, {
      dataTransfer: { files: [new File(['a'], 'a.mp4'), new File(['b'], 'b.mp4')] },
    });
    await expect(tool.save()).rejects.toThrow('one media file');
    const input = wrapper.querySelector('.le-media .le-input') as HTMLInputElement;
    input.value = 'http://example.com/a.mp4';
    await expect(
      new LessonMediaTool({ data: { mediaType: 'video', src: input.value } }).save(),
    ).rejects.toThrow('https URL');
  });
});
