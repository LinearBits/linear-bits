/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { resetProblemMemoryCardsForTesting } from '@/store/persistence/problemMemoryCards';
import { MemorySceneCardCreator } from './MemorySceneCardCreator';
import { resetUnsavedMemorySceneDraftsForTests } from './memorySceneUnsavedDrafts';
import {
  createEmptyStudioMemoryScene,
  readStudioMemoryScene,
  writeStudioMemoryScene,
} from './studioMemorySceneState';

const access = vi.hoisted(() => ({
  canMark: true,
  canSave: true,
  savesToAccount: true,
  needsSignIn: false,
  pending: false,
  planUnresolved: false,
  requireAccount: vi.fn(() => true),
}));
vi.mock('@/hooks/usePersonalizationAccess', () => ({
  usePersonalizationAccess: () => access,
}));

const MERGE_ID = 'prep-arrays-merge-two-sorted-arrays';

function renderCreator(
  props: Partial<{
    problemId: string;
    problemTitle: string;
    memoryAnchor: string;
    starterTemplateId: 'blank' | 'rear-loader' | 'hungry-dog' | 'hero-signal' | 'treasure-route';
    compact: boolean;
    onClose: () => void;
  }> = {},
) {
  return render(
    <MemorySceneCardCreator
      problemId={props.problemId ?? MERGE_ID}
      problemTitle={props.problemTitle ?? 'Merge two sorted arrays'}
      memoryAnchor={props.memoryAnchor ?? 'Fill the spare room from the back.'}
      starterTemplateId={props.starterTemplateId ?? 'rear-loader'}
      {...(props.compact != null ? { compact: props.compact } : {})}
      {...(props.onClose ? { onClose: props.onClose } : {})}
    />,
  );
}

describe('MemorySceneCardCreator', () => {
  beforeEach(() => {
    Object.assign(access, {
      canMark: true,
      canSave: true,
      savesToAccount: true,
      needsSignIn: false,
      pending: false,
      planUnresolved: false,
    });
    access.requireAccount.mockReset().mockReturnValue(true);
    resetProblemMemoryCardsForTesting();
    resetUnsavedMemorySceneDraftsForTests();
    writeStudioMemoryScene(MERGE_ID, createEmptyStudioMemoryScene(), 0);
  });

  it('builds and persists an editable Dog + burger memory scene', () => {
    renderCreator();

    const template = screen.getByRole('button', { name: /Dog \+ burger/ });
    fireEvent.click(template);

    expect(template.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('Dog + burger template loaded. Every piece is editable.')).toBeTruthy();
    const dog = screen.getByRole('button', { name: 'Dog shape' });
    expect(screen.getByRole('button', { name: 'Burger shape' })).toBeTruthy();

    fireEvent.keyDown(dog, { key: 'ArrowRight' });
    fireEvent.click(screen.getByRole('button', { name: 'Rotate right' }));
    fireEvent.change(screen.getByLabelText('Card title'), {
      target: { value: 'Dog checks the bigger tail' },
    });
    fireEvent.change(screen.getByLabelText('Memory note'), {
      target: {
        value: 'Compare both tails, take the bigger burger, then move the write pointer left.',
      },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save scene card' }));

    expect(screen.getByText('Scene card saved on this device.')).toBeTruthy();
    const persisted = readStudioMemoryScene(MERGE_ID);
    expect(persisted).toMatchObject({
      version: 1,
      title: 'Dog checks the bigger tail',
      note: 'Compare both tails, take the bigger burger, then move the write pointer left.',
      background: 'dots',
      templateId: 'custom',
    });
    expect(persisted.updatedAt).toBeGreaterThan(0);
    expect(persisted.shapes.map(({ kind }) => kind)).toEqual(
      expect.arrayContaining(['dog', 'burger', 'arrow', 'heart', 'label']),
    );
    expect(persisted.shapes.find(({ kind }) => kind === 'dog')).toMatchObject({
      x: 224,
      rotation: 15,
    });
  });

  it.each([
    ['Free member', false, 'Keep it with Pro'],
    ['guest', true, 'Sign in & go Pro to keep it'],
  ])('keeps a %s scene in this browser and offers the account quietly', (_who, guest, cta) => {
    Object.assign(access, {
      canMark: false,
      canSave: true,
      savesToAccount: false,
      needsSignIn: guest,
    });
    renderCreator();
    fireEvent.click(screen.getByRole('button', { name: /Dog \+ burger/ }));
    const save = screen.getByRole('button', { name: 'Save scene card' });
    expect(save.querySelector('svg.lucide-save')).toBeTruthy();
    expect(save.querySelector('[data-pro-lock]')).toBeNull();
    fireEvent.click(save);

    expect(access.requireAccount).not.toHaveBeenCalled();
    expect(readStudioMemoryScene(MERGE_ID).shapes.length).toBeGreaterThan(0);
    expect(screen.getByText('Scene card saved on this device.')).toBeTruthy();
    expect(screen.queryByText(/syncing to your account/)).toBeNull();
    expect(screen.getByText('Saved in this browser, not in your account.')).toBeTruthy();
    expect(screen.getByText(cta)).toBeTruthy();
  });

  it('keeps the draft unsaved and shows no upsell while identity is unsettled', () => {
    Object.assign(access, {
      canMark: false,
      canSave: false,
      savesToAccount: false,
      pending: true,
      planUnresolved: true,
    });
    renderCreator();
    fireEvent.click(screen.getByRole('button', { name: /Dog \+ burger/ }));
    const save = screen.getByRole('button', { name: 'Save scene card' }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    expect(save.querySelector('[data-pro-lock]')).toBeNull();
    fireEvent.click(save);

    expect(access.requireAccount).not.toHaveBeenCalled();
    expect(readStudioMemoryScene(MERGE_ID).shapes).toEqual([]);
    expect(screen.queryByRole('note')).toBeNull();
    expect(screen.getByRole('button', { name: 'Dog shape' })).toBeTruthy();
  });

  it('starts a new non-Merge problem with a blank problem-specific canvas', () => {
    renderCreator({
      problemId: 'imp-60-coin-change-ii',
      problemTitle: 'Coin Change II',
      memoryAnchor: 'Process one coin at a time.',
      starterTemplateId: 'blank',
    });

    expect(screen.getByRole('button', { name: /Blank canvas/ }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(screen.getByText('0/24 pieces')).toBeTruthy();
    expect(screen.getByPlaceholderText('Name this visual hook for Coin Change II')).toBeTruthy();
  });

  it('resets an unsaved scene when navigating to another problem', () => {
    const { rerender } = renderCreator();
    expect(screen.getByText('6/24 pieces')).toBeTruthy();

    rerender(
      <MemorySceneCardCreator
        problemId="imp-60-coin-change-ii"
        problemTitle="Coin Change II"
        memoryAnchor="Process one coin at a time."
      />,
    );

    expect(screen.getByText('0/24 pieces')).toBeTruthy();
    expect(screen.getByPlaceholderText('Name this visual hook for Coin Change II')).toBeTruthy();
  });

  it('keeps an empty canvas after clearing a saved scene and preserves undo', () => {
    renderCreator();
    fireEvent.click(screen.getByRole('button', { name: /Dog \+ burger/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Save scene card' }));
    expect(readStudioMemoryScene(MERGE_ID).shapes.length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'Clear scene' }));

    expect(readStudioMemoryScene(MERGE_ID).shapes).toEqual([]);
    expect(screen.getByText('0/24 pieces')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Dog shape' })).toBeNull();
    expect(screen.getByText('Scene cleared on this device.')).toBeTruthy();

    const undo = screen.getByRole('button', { name: 'Undo' });
    expect(undo.hasAttribute('disabled')).toBe(false);
    fireEvent.click(undo);
    expect(screen.getByRole('button', { name: 'Dog shape' })).toBeTruthy();
  });

  it('does not close on Escape while typing in the title field', () => {
    const onClose = vi.fn();
    renderCreator({
      compact: true,
      onClose,
      starterTemplateId: 'blank',
    });

    const title = screen.getByLabelText('Scene title');
    fireEvent.focus(title);
    fireEvent.keyDown(title, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();

    const originalConfirm = window.confirm;
    const confirm = vi.fn(() => true);
    window.confirm = confirm;
    try {
      fireEvent.keyDown(screen.getByRole('region', { name: /Personal .+ memory scene/ }), {
        key: 'Escape',
      });
      expect(onClose).toHaveBeenCalledTimes(1);
      // Nothing was drawn yet, so there was nothing to confirm discarding.
      expect(confirm).not.toHaveBeenCalled();
    } finally {
      window.confirm = originalConfirm;
    }
  });

  it('asks before Escape or close discards an unsaved docked scene', async () => {
    const onClose = vi.fn();
    const originalConfirm = window.confirm;
    const confirm = vi.fn(() => false);
    window.confirm = confirm;
    try {
      renderCreator({ compact: true, onClose, starterTemplateId: 'blank' });
      fireEvent.click(screen.getByRole('button', { name: 'Add Dog' }));
      const region = screen.getByRole('region', { name: /Personal .+ memory scene/ });

      fireEvent.keyDown(region, { key: 'Escape' });
      expect(confirm).toHaveBeenCalledTimes(1);
      expect(onClose).not.toHaveBeenCalled();
      expect(screen.getByRole('button', { name: 'Dog shape' })).toBeTruthy();

      fireEvent.click(screen.getByRole('button', { name: 'Close memory scene' }));
      expect(confirm).toHaveBeenCalledTimes(2);
      expect(onClose).not.toHaveBeenCalled();

      confirm.mockReturnValue(true);
      fireEvent.keyDown(region, { key: 'Escape' });
      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    } finally {
      window.confirm = originalConfirm;
    }
  });

  it('keeps an unsaved docked draft, with its undo, when the panel unmounts it', () => {
    const first = renderCreator({ compact: true, onClose: vi.fn(), starterTemplateId: 'blank' });
    fireEvent.click(screen.getByRole('button', { name: 'Add Dog' }));
    fireEvent.change(screen.getByLabelText('Scene title'), { target: { value: 'Dog guards' } });
    // A panel switch unmounts the creator without asking.
    first.unmount();

    renderCreator({ compact: true, onClose: vi.fn(), starterTemplateId: 'blank' });
    expect(screen.getByRole('button', { name: 'Dog shape' })).toBeTruthy();
    expect((screen.getByLabelText('Scene title') as HTMLInputElement).value).toBe('Dog guards');
    expect(readStudioMemoryScene(MERGE_ID).shapes).toEqual([]);

    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect((screen.getByLabelText('Scene title') as HTMLInputElement).value).toBe('');
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.queryByRole('button', { name: 'Dog shape' })).toBeNull();
  });

  it('drops the kept draft once it is saved or discarded on purpose', async () => {
    const originalConfirm = window.confirm;
    window.confirm = vi.fn(() => true);
    try {
      const onClose = vi.fn();
      const first = renderCreator({ compact: true, onClose, starterTemplateId: 'blank' });
      fireEvent.click(screen.getByRole('button', { name: 'Add Dog' }));
      fireEvent.click(screen.getByRole('button', { name: 'Close memory scene' }));
      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      first.unmount();

      const second = renderCreator({ compact: true, onClose, starterTemplateId: 'blank' });
      expect(screen.queryByRole('button', { name: 'Dog shape' })).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Add Dog' }));
      fireEvent.click(screen.getByRole('button', { name: 'Create' }));
      second.unmount();

      renderCreator({ compact: true, onClose, starterTemplateId: 'blank' });
      expect(screen.getByRole('button', { name: 'Dog shape' })).toBeTruthy();
      // The saved scene, not a draft over it: nothing to save and nothing to undo.
      expect(screen.getByRole('button', { name: 'Save' }).hasAttribute('disabled')).toBe(true);
      expect(screen.getByRole('button', { name: 'Undo' }).hasAttribute('disabled')).toBe(true);
    } finally {
      window.confirm = originalConfirm;
    }
  });

  it('keeps each problem its own draft when the creator switches problems', () => {
    const { rerender } = renderCreator({ starterTemplateId: 'blank' });
    fireEvent.click(screen.getByRole('button', { name: 'Add Dog' }));

    const coinChange = (
      <MemorySceneCardCreator
        problemId="imp-60-coin-change-ii"
        problemTitle="Coin Change II"
        memoryAnchor="Process one coin at a time."
        starterTemplateId="blank"
      />
    );
    rerender(coinChange);
    expect(screen.queryByRole('button', { name: 'Dog shape' })).toBeNull();

    rerender(
      <MemorySceneCardCreator
        problemId={MERGE_ID}
        problemTitle="Merge two sorted arrays"
        memoryAnchor="Fill the spare room from the back."
        starterTemplateId="blank"
      />,
    );
    expect(screen.getByRole('button', { name: 'Dog shape' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Undo' }).hasAttribute('disabled')).toBe(false);
  });

  it('records drag moves in undo history', () => {
    renderCreator({ starterTemplateId: 'blank' });
    fireEvent.click(screen.getByRole('button', { name: 'Add Dog' }));

    const dog = screen.getByRole('button', { name: 'Dog shape' });
    const canvas = document.querySelector('[data-studio-memory-scene="true"]') as SVGSVGElement;
    expect(canvas).toBeTruthy();

    Object.defineProperty(canvas, 'getBoundingClientRect', {
      configurable: true,
      value: () => ({
        left: 0,
        top: 0,
        width: 640,
        height: 360,
        right: 640,
        bottom: 360,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      }),
    });

    fireEvent.pointerDown(dog, { pointerId: 1, clientX: 288, clientY: 154, buttons: 1 });
    fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 360, clientY: 200, buttons: 1 });
    fireEvent.pointerUp(canvas, { pointerId: 1, clientX: 360, clientY: 200 });

    expect(screen.getByText('Piece moved.')).toBeTruthy();
    const undo = screen.getByRole('button', { name: 'Undo' });
    expect(undo.hasAttribute('disabled')).toBe(false);
    fireEvent.click(undo);
    expect(screen.getByText('Undid the last scene change.')).toBeTruthy();
  });

  it('moves a dragged piece at most once per frame and lands it exactly on release', () => {
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) =>
      frames.push(callback),
    );
    vi.stubGlobal('cancelAnimationFrame', () => undefined);
    const runFrames = () => act(() => frames.splice(0).forEach((callback) => callback(0)));
    try {
      renderCreator({ starterTemplateId: 'blank' });
      fireEvent.click(screen.getByRole('button', { name: 'Add Dog' }));
      const canvas = document.querySelector('[data-studio-memory-scene="true"]') as SVGSVGElement;
      Object.defineProperty(canvas, 'getBoundingClientRect', {
        configurable: true,
        value: () => ({ left: 0, top: 0, width: 640, height: 360, right: 640, bottom: 360 }),
      });
      const position = () =>
        screen
          .getByRole('button', { name: 'Dog shape' })
          .getAttribute('transform')
          ?.match(/^translate\((\S+) (\S+)\)/)
          ?.slice(1);
      runFrames();
      const start = position();
      expect(start).toEqual(['320', '190']);

      fireEvent.pointerDown(screen.getByRole('button', { name: 'Dog shape' }), {
        pointerId: 1,
        clientX: 320,
        clientY: 190,
        buttons: 1,
      });
      fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 340, clientY: 200, buttons: 1 });
      fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 360, clientY: 220, buttons: 1 });
      expect(position()).toEqual(start);
      expect(frames).toHaveLength(1);

      runFrames();
      expect(position()).toEqual(['360', '220']);

      // Released before the frame for the last move: the piece lands there anyway.
      fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 400, clientY: 240, buttons: 1 });
      fireEvent.pointerUp(canvas, { pointerId: 1, clientX: 400, clientY: 240 });
      expect(position()).toEqual(['400', '240']);
      expect(screen.getByText('Piece moved.')).toBeTruthy();
      runFrames();
      expect(position()).toEqual(['400', '240']);

      fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
      expect(position()).toEqual(start);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('undoes a run of title edits as one step', () => {
    renderCreator({ starterTemplateId: 'blank' });
    const title = () => screen.getByLabelText('Card title') as HTMLInputElement;
    const before = title().value;

    // `onChange` fires per keystroke, so treating each as its own undo entry made
    // undo walk back through the title one character at a time.
    fireEvent.change(title(), { target: { value: 'First title' } });
    fireEvent.change(title(), { target: { value: 'Second title' } });

    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(title().value).toBe(before);
  });

  it('undoes a run of sticker text edits as one step', () => {
    renderCreator({ starterTemplateId: 'blank' });
    fireEvent.click(screen.getByRole('button', { name: 'Add Word' }));
    const sticker = () => screen.getByLabelText('Sticker text') as HTMLInputElement;
    expect(sticker().value).toBe('REMEMBER');

    fireEvent.change(sticker(), { target: { value: 'R' } });
    fireEvent.change(sticker(), { target: { value: 'RE' } });
    fireEvent.change(sticker(), { target: { value: 'REAR' } });

    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Word shape' }));
    fireEvent.keyDown(screen.getByRole('button', { name: 'Word shape' }), { key: 'Enter' });
    expect(sticker().value).toBe('REMEMBER');
  });

  it('trims sticker text on blur inside the same undo step', () => {
    renderCreator({ starterTemplateId: 'blank' });
    fireEvent.click(screen.getByRole('button', { name: 'Add Word' }));
    const sticker = () => screen.getByLabelText('Sticker text') as HTMLInputElement;

    fireEvent.change(sticker(), { target: { value: 'REAR ' } });
    fireEvent.blur(sticker());
    expect(sticker().value).toBe('REAR');

    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    fireEvent.keyDown(screen.getByRole('button', { name: 'Word shape' }), { key: 'Enter' });
    expect(sticker().value).toBe('REMEMBER');
  });

  it('a drag ends a typing run, so undo reverts the drag and later typing separately', () => {
    renderCreator({ starterTemplateId: 'blank' });
    fireEvent.click(screen.getByRole('button', { name: 'Add Dog' }));
    const title = () => screen.getByLabelText('Card title') as HTMLInputElement;
    const canvas = document.querySelector('[data-studio-memory-scene="true"]') as SVGSVGElement;
    Object.defineProperty(canvas, 'getBoundingClientRect', {
      configurable: true,
      value: () => ({ left: 0, top: 0, width: 640, height: 360, right: 640, bottom: 360 }),
    });
    const position = () =>
      screen
        .getByRole('button', { name: 'Dog shape' })
        .getAttribute('transform')
        ?.match(/^translate\((\S+) (\S+)\)/)
        ?.slice(1);

    fireEvent.change(title(), { target: { value: 'First' } });
    const [x, y] = position()!.map(Number);
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Dog shape' }), {
      pointerId: 1,
      clientX: x,
      clientY: y,
      buttons: 1,
    });
    fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 400, clientY: 240, buttons: 1 });
    fireEvent.pointerUp(canvas, { pointerId: 1, clientX: 400, clientY: 240 });
    expect(position()).toEqual(['400', '240']);
    fireEvent.change(title(), { target: { value: 'First and second' } });

    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(title().value).toBe('First');
    expect(position()).toEqual(['400', '240']);
  });

  it('does not duplicate a piece past the scene cap that saving would drop', () => {
    renderCreator({ starterTemplateId: 'blank' });
    for (let i = 0; i < 24; i += 1) {
      fireEvent.click(screen.getByRole('button', { name: 'Add Dog' }));
    }
    expect(screen.getByText('24/24 pieces')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Duplicate shape' }));

    expect(screen.getByText('24/24 pieces')).toBeTruthy();
  });
});
