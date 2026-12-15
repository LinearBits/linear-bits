// @vitest-environment happy-dom
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PEG_GLYPHS, type PegGlyphId } from './pegGlyphs';
import { ALL_PEGS, type PegOption } from './pegs';
import { PegAuthoredScene } from './PegAuthoredScene';
import { PegScene } from './PegScene';
import { PegObjectStudio } from './PegObjectStudio';
import { memoryAlphabetSceneAsset } from './memoryAlphabetSceneAssets.generated';
import { PEG_SCENE_STORIES, type SceneAction } from './pegSceneStories';
import { pegSceneStoryText } from './pegSceneStoryText';

function storyMoment(root: ParentNode): string | null {
  return (
    root.querySelector('[data-story-moment]')?.getAttribute('data-story-moment') ??
    root.querySelector('[data-scene-moment]')?.getAttribute('data-scene-moment') ??
    null
  );
}

function optionFor(glyph: PegGlyphId): PegOption {
  return (
    ALL_PEGS.flatMap((peg) => peg.options).find((option) => option.glyph === glyph) ?? {
      id: `preview-${glyph}`,
      name: glyph,
      glyph,
      system: 'personal',
      tint: 'mint',
      why: '',
    }
  );
}

afterEach(() => vi.useRealTimers());

describe('authored stories across the picture catalog', () => {
  it('covers every glyph with a distinct physical encounter at a house address', () => {
    expect(new Set([...Object.keys(PEG_SCENE_STORIES), 'heart'])).toEqual(
      new Set(Object.keys(PEG_GLYPHS)),
    );
    expect(new Set(Object.values(PEG_SCENE_STORIES).map((story) => story[1])).size).toBe(
      Object.keys(PEG_SCENE_STORIES).length,
    );
    for (const option of ALL_PEGS.flatMap((peg) => peg.options)) {
      if (option.glyph === 'heart') continue;
      for (const language of ['en', 'es', 'fr', 'ar'] as const) {
        const copy = pegSceneStoryText(option, language)!;
        expect(Object.values(copy.narration).join(' ')).not.toContain('{actor}');
        expect(copy.narration.windup).not.toEqual(copy.narration.reveal);
      }
    }
  });

  it('renders every action with local SVG references, a real consequence, and an intact isolated object', () => {
    const representatives = new Map<SceneAction, PegGlyphId>();
    for (const [glyph, [action]] of Object.entries(PEG_SCENE_STORIES))
      representatives.set(action, glyph as PegGlyphId);
    const { container, rerender } = render(<div />);
    for (const [action, glyph] of representatives) {
      const option = optionFor(glyph);
      rerender(
        <>
          <PegAuthoredScene option={option} id={`${glyph}-windup`} moment="windup" />
          <PegAuthoredScene option={option} id={`${glyph}-impact`} moment="impact" />
          <PegAuthoredScene option={option} id={`${glyph}-reveal`} moment="reveal" />
        </>,
      );
      const scenes = [...container.querySelectorAll('.peg-art__drawing')];
      expect(scenes.map((scene) => scene.getAttribute('data-story-moment'))).toEqual([
        'windup',
        'impact',
        'reveal',
      ]);
      expect(scenes[0]!.querySelector('[data-scene-consequence]')?.getAttribute('opacity')).toBe(
        '0',
      );
      expect(scenes[2]!.querySelector('[data-scene-consequence]')?.getAttribute('opacity')).toBe(
        '1',
      );
      expect(scenes[0]!.outerHTML).not.toEqual(scenes[1]!.outerHTML);
      expect(scenes[2]!.querySelector(`[data-scene-effect="${action}"]`)).toBeTruthy();
      expect(scenes[2]!.querySelector('[data-scene-depth="hallway"]')).toBeTruthy();
      const allIds = [...container.querySelectorAll('[id]')].map((element) => element.id);
      expect(new Set(allIds).size).toBe(allIds.length);
      for (const scene of scenes) {
        const local = new Set([...scene.querySelectorAll('[id]')].map((element) => element.id));
        for (const element of scene.querySelectorAll('*'))
          for (const attribute of element.attributes) {
            for (const match of attribute.value.matchAll(/url\(#([^)]*)\)/g))
              expect(local.has(match[1]!)).toBe(true);
            if (attribute.name === 'href' && attribute.value.startsWith('#'))
              expect(local.has(attribute.value.slice(1))).toBe(true);
          }
      }
      rerender(<PegScene option={option} isolated />);
      expect(
        container.querySelector('[data-story-moment], [data-room-prop], [data-scene-consequence]'),
      ).toBeNull();
      expect(container.querySelector('.peg-art__subject')).toBeTruthy();
    }
  });

  it('replays any picture, pauses manually, and resets when switching between authored stories', () => {
    vi.useFakeTimers();
    const { container, rerender } = render(<PegObjectStudio option={optionFor('jar')} />);
    const moment = () => storyMoment(container);
    fireEvent.click(screen.getByRole('button', { name: 'Replay the scene' }));
    expect(moment()).toBe('windup');
    expect((screen.getByRole('button', { name: 'Copy SVG' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    act(() => vi.advanceTimersByTime(1800));
    expect(moment()).toBe('impact');
    fireEvent.click(screen.getByRole('button', { name: 'Pause the scene' }));
    act(() => vi.advanceTimersByTime(6000));
    expect(moment()).toBe('impact');
    fireEvent.click(screen.getByRole('button', { name: '3. The reaction' }));
    expect(moment()).toBe('reveal');
    const jarConsequence = container.querySelector('[data-scene-consequence="jar"]');
    if (jarConsequence) expect(jarConsequence.getAttribute('opacity')).toBe('1');
    fireEvent.click(screen.getByRole('button', { name: 'Replay the scene' }));
    rerender(<PegObjectStudio option={optionFor('kite')} />);
    act(() => vi.advanceTimersByTime(6000));
    expect(moment()).toBe('reveal');
    expect(
      container.querySelector('[data-story-glyph]')?.getAttribute('data-story-glyph') ??
        container.querySelector('[data-glyph]')?.getAttribute('data-glyph'),
    ).toBe('kite');
    expect(screen.getByRole('button', { name: 'Replay the scene' })).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Object only' }));
    expect(container.querySelector('[data-story-moment]')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Replay the scene' })).toBeNull();
  });

  it('uses a breath for candles and a bow for violins instead of a generic hammer', () => {
    const { container, rerender } = render(
      <PegAuthoredScene option={optionFor('candle')} id="tool-candle" moment="reveal" />,
    );
    expect(container.querySelector('[data-scene-tool="breath"]')).toBeTruthy();
    expect(container.querySelector('[data-scene-tool="hammer"]')).toBeNull();
    rerender(<PegAuthoredScene option={optionFor('violin')} id="tool-violin" moment="reveal" />);
    expect(container.querySelector('[data-scene-tool="bow"]')).toBeTruthy();
  });

  it('preserves exact count pictures without adding copies or unrelated objects', () => {
    const options = ALL_PEGS.flatMap((peg) => peg.options).filter(
      (option) =>
        !memoryAlphabetSceneAsset(option.id) &&
        (option.system === 'count' ||
          /^(moon-diner|undersea-heist|cloud-circus)-/.test(option.glyph)),
    );
    const { container, rerender } = render(<div />);
    for (const option of options) {
      rerender(<PegScene option={option} />);
      expect(container.querySelector('[data-memory-copy]'), option.id).toBeNull();
      expect(
        container.querySelector('[data-scene-consequence]')?.getAttribute('data-scene-consequence'),
      ).toBe(option.glyph);
      expect(
        new Set(
          [...container.querySelectorAll('[data-memory-object]')].map((element) =>
            element.getAttribute('data-memory-object'),
          ),
        ),
      ).toEqual(new Set([option.glyph]));
    }
  });
});
