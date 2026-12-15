/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, waitFor } from '@testing-library/react';
import { apiUrl } from '@linearbits/shared/api/request';
import { CalloutTool } from './callout';
import { CodeTool } from './code';
import { LessonImageTool } from './image';
import { ProblemRefTool } from './problemRef';
import { StepsTool } from './steps';
import { uploadAdminMemorySceneImage } from '../../memory/memoryScenesApi';
import { prepareSceneImageUpload } from '../../memory/sceneImageUpload';

vi.mock('../../memory/memoryScenesApi', () => ({ uploadAdminMemorySceneImage: vi.fn() }));
vi.mock('../../memory/sceneImageUpload', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../memory/sceneImageUpload')>();
  return { ...actual, prepareSceneImageUpload: vi.fn() };
});

const editorApi = {
  blocks: { getCurrentBlockIndex: () => 0, stretchBlock: () => undefined },
  styles: { block: 'ce-block', loader: 'cdx-loader', input: 'cdx-input' },
  i18n: { t: (value: string) => value },
};

describe('StepsTool', () => {
  it('keeps the marker rule on the caption Editor.js actually sanitizes', () => {
    // Editor.js merges inline-tool rules into the TOP level only, so a nested
    // field has to carry `mark` itself or highlights are unwrapped on save.
    expect(StepsTool.sanitize.steps.caption).toMatchObject({ mark: { class: 'cdx-marker' } });
  });
});

describe('plain input fields', () => {
  it('are returned untouched by the Editor.js sanitizer', () => {
    // A `{}` rule parses the value as HTML, so `Map<K, V>` came back as "Map".
    expect(StepsTool.sanitize.steps.title).toBe(true);
    expect(CodeTool.sanitize.caption).toBe(true);
    expect(CalloutTool.sanitize.title).toBe(true);
    expect(ProblemRefTool.sanitize.note).toBe(true);
  });
});

describe('CodeTool', () => {
  it('surfaces a runnable challenge so deleting the block is not silent', () => {
    const tool = new CodeTool({
      data: {
        lang: 'python',
        code: 'print(1)',
        caption: '',
        id: 'bfs-warmup',
        run: { challenge: 'Return 2 instead.' },
      },
    });

    expect(tool.render().textContent).toContain('Runnable challenge · id: bfs-warmup');
  });

  it('says nothing extra for a plain code block', () => {
    const tool = new CodeTool({ data: { lang: 'ts', code: 'const a = 1;', caption: '' } });

    expect(tool.render().textContent).not.toContain('Runnable');
  });
});

describe('LessonImageTool', () => {
  beforeEach(() => {
    vi.mocked(prepareSceneImageUpload).mockResolvedValue({
      blob: new Blob(['prepared'], { type: 'image/webp' }),
      width: 400,
      height: 300,
    });
    vi.mocked(uploadAdminMemorySceneImage).mockResolvedValue({
      ok: true,
      status: 201,
      data: {
        image: {
          src: `/api/learn/scene-images/${'a'.repeat(64)}.webp`,
          label: 'diagram.webp',
          mime: 'image/webp',
          width: 400,
          height: 300,
          bytes: 1000,
          createdAt: '2026-10-31T00:00:00Z',
        },
      },
    });
  });

  it('accepts image files and https URLs while rejecting insecure URLs', () => {
    expect(LessonImageTool.pasteConfig.files.mimeTypes).toContain('image/png');
    expect(LessonImageTool.pasteConfig.patterns.image.test('http://x.dev/a.png')).toBe(false);
    expect(LessonImageTool.pasteConfig.patterns.image.test('https://x.dev/a.png')).toBe(true);
    expect(LessonImageTool.pasteConfig.patterns.image.test('https://x.dev/a.png?version=2')).toBe(
      true,
    );
  });

  it('keeps a non-https URL out of the block and says why', async () => {
    const tool = new LessonImageTool({ data: { url: '', caption: '' }, api: editorApi });
    const wrapper = tool.render();
    expect(wrapper.textContent).toContain('Choose, drop, or paste');

    const input = wrapper.querySelector('.le-input') as HTMLInputElement;
    input.value = 'http://insecure.dev/a.png';
    input.dispatchEvent(new Event('change'));

    expect(tool.data.url).toBe('');
    expect(wrapper.textContent).toContain('Only https image URLs or uploaded images');
    await expect(tool.save(wrapper)).rejects.toThrow('Only https image URLs or uploaded images');
  });

  it('previews a stored image against the active API origin', () => {
    const src = `/api/learn/scene-images/${'b'.repeat(64)}.webp`;
    const tool = new LessonImageTool({ data: { url: src, caption: '' }, api: editorApi });
    tool.render();
    expect(tool.nodes.image?.src).toBe(apiUrl(src));
  });

  it.each(['picker', 'drop', 'paste'] as const)(
    'uploads a %s image as a portable lesson URL',
    async (method) => {
      const tool = new LessonImageTool({ data: { url: '', caption: '' }, api: editorApi });
      const wrapper = tool.render();
      const file = new File(['png'], 'diagram.png', { type: 'image/png' });

      if (method === 'picker') {
        fireEvent.change(wrapper.querySelector('input[type="file"]')!, {
          target: { files: [file] },
        });
      } else if (method === 'drop') {
        fireEvent.drop(wrapper, { dataTransfer: { files: [file] } });
      } else {
        tool.onPaste({ type: 'file', detail: { file } });
      }

      await waitFor(() => expect(uploadAdminMemorySceneImage).toHaveBeenCalled());
      expect(prepareSceneImageUpload).toHaveBeenCalledWith(file);
      expect(vi.mocked(uploadAdminMemorySceneImage).mock.calls[0]?.[1]).toBe('diagram.webp');
      expect((await tool.save(wrapper)).url).toBe(`/api/learn/scene-images/${'a'.repeat(64)}.webp`);
      expect(wrapper.textContent).toContain('Image uploaded. Save the lesson');
      vi.clearAllMocks();
    },
  );

  it('waits for an image upload before saving the lesson block', async () => {
    let finishPreparation!: (value: Awaited<ReturnType<typeof prepareSceneImageUpload>>) => void;
    vi.mocked(prepareSceneImageUpload).mockImplementation(
      () => new Promise((resolve) => (finishPreparation = resolve)),
    );
    const tool = new LessonImageTool({ data: { url: '', caption: '' }, api: editorApi });
    const wrapper = tool.render();
    tool.onPaste({
      type: 'file',
      detail: { file: new File(['png'], 'diagram.png', { type: 'image/png' }) },
    });

    const saved = tool.save(wrapper);
    expect(uploadAdminMemorySceneImage).not.toHaveBeenCalled();
    finishPreparation({
      blob: new Blob(['prepared'], { type: 'image/webp' }),
      width: 400,
      height: 300,
    });

    await expect(saved).resolves.toMatchObject({
      url: `/api/learn/scene-images/${'a'.repeat(64)}.webp`,
    });
  });

  it('does not save a block after its image upload fails', async () => {
    vi.mocked(prepareSceneImageUpload).mockRejectedValue(new Error('Image is too large'));
    const tool = new LessonImageTool({ data: { url: '', caption: '' }, api: editorApi });
    const wrapper = tool.render();
    tool.onPaste({
      type: 'file',
      detail: { file: new File(['png'], 'diagram.png', { type: 'image/png' }) },
    });

    await expect(tool.save(wrapper)).rejects.toThrow('Image is too large');
    expect(wrapper.textContent).toContain('Image is too large');
  });

  it('blocks saving after an image upload fails until the source is corrected', async () => {
    const guard = vi.fn();
    vi.mocked(prepareSceneImageUpload).mockRejectedValue(new Error('Image is too large'));
    const tool = new LessonImageTool({
      data: { url: '', caption: '' },
      api: editorApi,
      config: { onSaveBlockedChange: guard },
    });
    const wrapper = tool.render();
    tool.onPaste({
      type: 'file',
      detail: { file: new File(['png'], 'diagram.png', { type: 'image/png' }) },
    });
    expect(guard).toHaveBeenCalledWith(tool, true);
    await expect(tool.save(wrapper)).rejects.toThrow('Image is too large');
    expect(guard).not.toHaveBeenCalledWith(tool, false);
    typeUrl(wrapper, 'https://cdn.example.com/diagram.png');
    expect(guard).toHaveBeenCalledWith(tool, false);
  });

  it('does not silently save an image block after a multi-file drop', async () => {
    const tool = new LessonImageTool({ data: { url: '', caption: '' }, api: editorApi });
    const wrapper = tool.render();
    const files = [
      new File(['one'], 'one.png', { type: 'image/png' }),
      new File(['two'], 'two.png', { type: 'image/png' }),
    ];
    fireEvent.drop(wrapper, { dataTransfer: { files } });

    await expect(tool.save(wrapper)).rejects.toThrow('Choose one image at a time');
    expect(prepareSceneImageUpload).not.toHaveBeenCalled();
  });

  it('saves a retyped URL on a block whose preview already loaded', async () => {
    const tool = loadedTool('https://old.dev/a.png');
    const wrapper = tool.nodes.wrapper!;

    typeUrl(wrapper, 'https://new.dev/b.png');

    // The base class saves from the rendered <img>, so the field and the
    // preview have to agree or the edit is thrown away on save.
    expect(wrapper.querySelector('img')).toBeTruthy();
    expect((await tool.save(wrapper)).url).toBe('https://new.dev/b.png');
  });

  it('saves an emptied URL as empty rather than as the page it is rendered on', async () => {
    const tool = loadedTool('https://old.dev/a.png');
    const wrapper = tool.nodes.wrapper!;

    typeUrl(wrapper, '');

    // A cleared `src` resolves back to the console's own https page URL, which
    // the lesson adapter would happily store as the image.
    expect((await tool.save(wrapper)).url).toBe('');
  });
});

/** A tool whose image has finished loading — the state the browser appends the `<img>` in. */
function loadedTool(url: string) {
  const tool = new LessonImageTool({ data: { url, caption: '' }, api: editorApi });
  tool.render();
  tool.nodes.image!.dispatchEvent(new Event('load'));
  return tool;
}

function typeUrl(wrapper: HTMLElement, value: string) {
  const input = wrapper.querySelector('.le-input') as HTMLInputElement;
  input.value = value;
  input.dispatchEvent(new Event('change'));
}
