/**
 * @vitest-environment happy-dom
 */
import DOMPurify from 'dompurify';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { apiUrl } from '@linearbits/shared/api/request';
import { LessonEditor } from './LessonEditor';
import { uploadAdminMemorySceneImage } from '../memory/memoryScenesApi';
import { prepareSceneImageUpload } from '../memory/sceneImageUpload';
import { uploadLessonMedia } from './lessonMediaApi';

vi.mock('../memory/memoryScenesApi', () => ({ uploadAdminMemorySceneImage: vi.fn() }));
vi.mock('../memory/sceneImageUpload', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../memory/sceneImageUpload')>();
  return { ...actual, prepareSceneImageUpload: vi.fn() };
});
vi.mock('./lessonMediaApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./lessonMediaApi')>()),
  uploadLessonMedia: vi.fn(),
}));

async function setInlineField(ariaLabel: string, html: string) {
  const field = await screen.findByRole('textbox', { name: ariaLabel });
  field.innerHTML = html;
  fireEvent.input(field);
}

describe('LessonEditor (Tiptap)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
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
    vi.mocked(uploadLessonMedia).mockResolvedValue({
      src: '/uploads/public/11111111-1111-4111-8111-111111111111.mp4',
      mediaType: 'video',
    });
  });

  it('surfaces a runnable challenge id on code blocks and edits cleanly without dropping metadata', () => {
    const onChange = vi.fn();
    const value = JSON.stringify({
      blocks: [
        {
          kind: 'code',
          id: 'bfs-warmup',
          lang: 'python',
          code: 'print(1)',
          caption: 'Map<K, V>',
          run: { challenge: 'Return 2 instead.' },
        },
      ],
    });
    render(<LessonEditor value={value} onChange={onChange} problems={[]} />);
    expect(screen.getByText('Runnable challenge · id: bfs-warmup')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Code body'), { target: { value: 'print(2)' } });
    const latest = JSON.parse(onChange.mock.calls.at(-1)?.[0] as string);
    expect(latest.blocks[0]).toMatchObject({
      kind: 'code',
      id: 'bfs-warmup',
      code: 'print(2)',
      caption: 'Map<K, V>',
      run: { challenge: 'Return 2 instead.' },
    });
  });

  it('uploads an image block via file picker, previews API URL, and blocks save on failure until fixed', async () => {
    const onChange = vi.fn();
    const onSaveBlockedChange = vi.fn();
    const initial = JSON.stringify({
      blocks: [
        {
          kind: 'image',
          src: 'https://cdn.example.com/initial.png',
          caption: 'Init',
        },
      ],
    });
    render(
      <LessonEditor
        value={initial}
        onChange={onChange}
        onSaveBlockedChange={onSaveBlockedChange}
        problems={[{ id: 'two-sum', title: 'Two Sum' }]}
      />,
    );

    const urlInput = screen.getByLabelText('Image URL') as HTMLInputElement;
    fireEvent.change(urlInput, { target: { value: 'http://insecure.dev/a.png' } });
    expect(screen.getByText(/Only https image URLs/i)).toBeTruthy();
    expect(onSaveBlockedChange).toHaveBeenLastCalledWith(true);

    const fileInput = screen.getByLabelText('Upload lesson image');
    fireEvent.change(fileInput, {
      target: { files: [new File(['png'], 'diagram.png', { type: 'image/png' })] },
    });
    await waitFor(() => expect(uploadAdminMemorySceneImage).toHaveBeenCalled());
    const uploadedSrc = `/api/learn/scene-images/${'a'.repeat(64)}.webp`;
    expect((screen.getByAltText('Init') as HTMLImageElement).src).toBe(apiUrl(uploadedSrc));
    await waitFor(() => expect(onSaveBlockedChange).toHaveBeenLastCalledWith(false));
  });

  it('uploads media, enforces save guard on error, and unblocks when deleted', async () => {
    const onSaveBlockedChange = vi.fn();
    vi.mocked(uploadLessonMedia).mockRejectedValueOnce(new Error('Storage unavailable'));
    render(
      <LessonEditor
        value=""
        onChange={() => {}}
        onSaveBlockedChange={onSaveBlockedChange}
        problems={[]}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: '+ Video / audio' }));
    const mediaInput = await screen.findByLabelText('Upload lesson video or audio');
    fireEvent.change(mediaInput, {
      target: { files: [new File(['mp4'], 'demo.mp4', { type: 'video/mp4' })] },
    });
    await waitFor(() => expect(screen.getByText('Storage unavailable')).toBeTruthy());
    expect(onSaveBlockedChange).toHaveBeenLastCalledWith(true);

    fireEvent.click(screen.getByRole('button', { name: 'Remove Video / audio block' }));
    await waitFor(() => expect(onSaveBlockedChange).toHaveBeenLastCalledWith(false));
  });

  it('inserts and serializes Callout, Steps (preserving angle brackets), and KeyPoints blocks', async () => {
    // happy-dom breaks DOMPurify element parsing; see packages/shared/src/lessons/media.dom.test.ts.
    const purify = vi.spyOn(DOMPurify, 'sanitize').mockImplementation((raw) => String(raw));
    try {
      const onChange = vi.fn();
      render(<LessonEditor value="" onChange={onChange} problems={[]} />);

      fireEvent.click(screen.getByRole('button', { name: '+ Callout' }));
      fireEvent.change(await screen.findByLabelText('Callout tone'), { target: { value: 'warn' } });
      fireEvent.change(screen.getByLabelText('Callout title'), { target: { value: 'Map<K, V>' } });
      await setInlineField('Callout text', 'Watch <b>bounds</b> now');

      fireEvent.click(screen.getByRole('button', { name: '+ Steps' }));
      fireEvent.change(await screen.findByLabelText('Step 1 title'), {
        target: { value: 'Init<T>' },
      });
      await setInlineField('Step 1 caption', 'Set <code>i = 0</code>');
      fireEvent.click(screen.getByRole('button', { name: 'Add step' }));
      await setInlineField('Step 2 caption', 'Advance');
      fireEvent.click(screen.getByRole('button', { name: 'Remove step 1' }));

      fireEvent.click(screen.getByRole('button', { name: '+ Key points' }));
      await setInlineField('Key point 1', 'First takeaway');
      fireEvent.click(screen.getByRole('button', { name: 'Add point' }));
      await setInlineField('Key point 2', 'Keep <mark class="cdx-marker">O(1)</mark>');
      fireEvent.click(screen.getByRole('button', { name: 'Remove point 1' }));

      await waitFor(() => {
        const latest = JSON.parse(onChange.mock.calls.at(-1)?.[0] as string);
        expect(latest.blocks).toEqual([
          { kind: 'callout', tone: 'warn', title: 'Map<K, V>', text: 'Watch **bounds** now' },
          { kind: 'steps', steps: [{ caption: 'Advance' }] },
          { kind: 'keyPoints', points: ['Keep ==O(1)=='] },
        ]);
      });
    } finally {
      purify.mockRestore();
    }
  });

  it('supports ProblemRef datalist suggestions and Table row/column/header editing', async () => {
    const purify = vi.spyOn(DOMPurify, 'sanitize').mockImplementation((raw) => String(raw));
    try {
      const onChange = vi.fn();
      const { container } = render(
        <LessonEditor
          value=""
          onChange={onChange}
          problems={[{ id: 'two-sum', title: 'Two Sum' }]}
        />,
      );

      fireEvent.click(screen.getByRole('button', { name: '+ Problem link' }));
      const itemInput = (await screen.findByLabelText('Problem item id')) as HTMLInputElement;
      const datalist = itemInput.getAttribute('list');
      expect(datalist).toBeTruthy();
      expect(container.querySelector(`datalist#${datalist} option[value="two-sum"]`)).toBeTruthy();
      fireEvent.change(itemInput, { target: { value: 'two-sum' } });
      fireEvent.change(screen.getByLabelText('Problem link note'), {
        target: { value: 'Uses HashMap<K, V>' },
      });

      fireEvent.click(screen.getByRole('button', { name: '+ Table' }));
      const headerCheckbox = (await screen.findByRole('checkbox', {
        name: 'Header row',
      })) as HTMLInputElement;
      expect(headerCheckbox.checked).toBe(true);
      fireEvent.click(headerCheckbox);
      await waitFor(() => expect(headerCheckbox.checked).toBe(false));

      fireEvent.click(screen.getByRole('button', { name: 'Add column' }));
      fireEvent.click(screen.getByRole('button', { name: 'Drop column' }));
      fireEvent.click(screen.getByRole('button', { name: 'Add row' }));
      await setInlineField('Row 2 column 1', '<b>bfs</b>');
      await setInlineField('Row 2 column 2', 'O(V + E)');
      fireEvent.click(screen.getByRole('button', { name: 'Remove row 1' }));

      await waitFor(() => {
        const latest = JSON.parse(onChange.mock.calls.at(-1)?.[0] as string);
        expect(latest.blocks).toEqual([
          { kind: 'problemRef', itemId: 'two-sum', note: 'Uses HashMap<K, V>' },
          { kind: 'table', rows: [['**bfs**', 'O(V + E)']] },
        ]);
      });
    } finally {
      purify.mockRestore();
    }
  });

  it('derives YouTube embed URLs, sanitizes HTML blocks, validates toolbar links, and supports undo/redo', async () => {
    const onChange = vi.fn();
    render(
      <LessonEditor
        value={JSON.stringify({ blocks: [{ kind: 'prose', text: 'Intro paragraph' }] })}
        onChange={onChange}
        problems={[]}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: '+ Embed' }));
    const sourceInput = await screen.findByLabelText('Embed source URL');
    fireEvent.change(sourceInput, {
      target: { value: 'https://www.youtube.com/watch?v=abc123XYZ' },
    });
    const iframe = await screen.findByTitle('youtube embed');
    await waitFor(() =>
      expect(iframe.getAttribute('src')).toBe('https://www.youtube.com/embed/abc123XYZ'),
    );
    fireEvent.change(screen.getByLabelText('Embed caption'), { target: { value: 'Walkthrough' } });

    fireEvent.click(screen.getByRole('button', { name: '+ HTML' }));
    fireEvent.change(await screen.findByLabelText('Safe HTML block'), {
      target: { value: '<p onclick="evil()">Clean<script>alert(1)</script></p>' },
    });

    await waitFor(() => {
      const latestBeforeUndo = JSON.parse(onChange.mock.calls.at(-1)?.[0] as string);
      expect(latestBeforeUndo.blocks).toHaveLength(3);
      expect(latestBeforeUndo.blocks).toContainEqual({ kind: 'prose', text: 'Intro paragraph' });
      expect(latestBeforeUndo.blocks).toContainEqual({
        kind: 'embed',
        provider: 'youtube',
        source: 'https://www.youtube.com/watch?v=abc123XYZ',
        embedUrl: 'https://www.youtube.com/embed/abc123XYZ',
        caption: 'Walkthrough',
      });
      const htmlBlock = latestBeforeUndo.blocks.find(
        (block: { kind: string }) => block.kind === 'html',
      ) as { kind: 'html'; html: string } | undefined;
      expect(htmlBlock?.html).toContain('Clean');
      expect(htmlBlock?.html).not.toMatch(/script|onclick/i);
    });

    fireEvent.click(screen.getByRole('button', { name: 'Heading 2' }));
    fireEvent.click(screen.getByRole('button', { name: 'Bold' }));
    fireEvent.click(screen.getByRole('button', { name: 'Highlight' }));
    fireEvent.click(screen.getByRole('button', { name: 'Link' }));
    const linkInput = await screen.findByLabelText('Link URL');
    fireEvent.change(linkInput, { target: { value: 'javascript:alert(1)' } });
    expect(screen.getByText('Use an http, https, or mailto link.')).toBeTruthy();
    fireEvent.change(linkInput, { target: { value: 'https://tiptap.dev' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply link' }));

    const undoButton = screen.getByRole('button', { name: 'Undo' }) as HTMLButtonElement;
    expect(undoButton.disabled).toBe(false);
    fireEvent.click(undoButton);
    await waitFor(() => {
      const redoButton = screen.getByRole('button', { name: 'Redo' }) as HTMLButtonElement;
      expect(redoButton.disabled).toBe(false);
      fireEvent.click(redoButton);
    });
  });
});
