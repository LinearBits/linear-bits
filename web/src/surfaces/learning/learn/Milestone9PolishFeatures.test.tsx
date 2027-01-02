/**
 * @vitest-environment happy-dom
 */
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { BookOpenIcon } from 'lucide-react';
import { resetLiveCatalogForTests, setLiveCatalog } from '@/content/catalogStore';
import { authoringCatalog } from '@/plugins/authoringCatalog.testSupport';
import * as downloads from '@/lib/utils/downloadBlob';
import { clearItemNote, setItemNote } from '@/store/persistence/notes';
import {
  clearProblemConfidence,
  setProblemConfidence,
} from '@/store/persistence/problemConfidence';
import { SCRATCH_VIEW_KEYS } from '@/store/persistence/scratchViews';
import { COACH_PROMPTS } from './ai/prompts/coachPrompts';
import { MemoryCanvas } from './memory/MemoryCanvas';
import { InterviewMnemonicPresets } from './memory-alphabet/InterviewMnemonicPresets';
import { MemoryAlphabetLocaleProvider } from './memory-alphabet/memoryAlphabetLocale';
import { PegSpeller } from './memory-alphabet/PegSpeller';
import { MindMapsAtlasView } from './mind-maps/MindMapsAtlasView';
import { InterviewCheatSheetButton } from '@/hooks/InterviewCheatSheetButton';
import PatternVerseGallery from './pattern-verse/PatternVerseGallery';
import { StarStoryBuilder } from './scratch/StarStoryBuilder';
import { SCRATCH_VIEW_META } from './scratch/views/scratchViewMeta';

vi.mock('./mind-maps/puzzle/MindMapPuzzleBoard', () => ({
  MindMapPuzzleBoard: () => <div data-testid="mock-puzzle-board">Board</div>,
}));

afterEach(() => {
  cleanup();
  localStorage.clear();
  resetLiveCatalogForTests();
  clearItemNote('binary-search');
  clearProblemConfidence('binary-search');
  vi.restoreAllMocks();
});

describe('Milestone 9 — STAR Stories, Cheat Sheet, Mnemonics, Bar-Raiser Prompts & Polish', () => {
  it('Feature #48: StarStoryBuilder drafts, estimates speaking time, persists, and exports .md', () => {
    expect(SCRATCH_VIEW_KEYS).toContain('stories');
    expect(SCRATCH_VIEW_META.stories.label).toBe('STAR stories');

    const downloadSpy = vi.spyOn(downloads, 'downloadText').mockImplementation(() => {});
    render(<StarStoryBuilder />);

    expect(screen.getByTestId('star-story-builder')).toBeTruthy();
    fireEvent.change(screen.getByPlaceholderText(/Cut p99 latency/i), {
      target: { value: 'Reduced p99 latency by 85%' },
    });
    fireEvent.change(screen.getByPlaceholderText(/System context/i), {
      target: {
        value: 'Checkout requests spiked 4x during flash sale causing cascading timeouts.',
      },
    });
    fireEvent.change(screen.getByPlaceholderText(/Concrete technical steps/i), {
      target: {
        value:
          'I profiled Redis hot keys, introduced local L1 token caching with 500ms TTL, and added circuit breakers.',
      },
    });
    fireEvent.change(screen.getByPlaceholderText(/Measurable outcome/i), {
      target: { value: 'Zero dropped checkouts and 85% lower tail latency.' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Save STAR story/i }));
    expect(screen.getByText('Story saved')).toBeTruthy();
    expect(screen.getByText('1/6')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Export \.md/i }));
    expect(downloadSpy).toHaveBeenCalledWith(
      'linearbits-star-stories.md',
      expect.stringContaining('Reduced p99 latency by 85%'),
      'text/markdown;charset=utf-8;',
    );
  });

  it('Feature #49: InterviewCheatSheetButton compiles notes and confidence gotchas into Markdown', () => {
    setLiveCatalog(authoringCatalog, 'static');
    setItemNote('binary-search', 'Watch integer overflow and inclusive right boundary.');
    setProblemConfidence('binary-search', 'tricky-edge', 'Off-by-one when lo === hi');
    const downloadSpy = vi.spyOn(downloads, 'downloadText').mockImplementation(() => {});

    render(<InterviewCheatSheetButton />);
    fireEvent.click(screen.getByTestId('compile-interview-cheatsheet-btn'));

    expect(downloadSpy).toHaveBeenCalledTimes(1);
    const [filename, content] = downloadSpy.mock.calls[0]!;
    expect(filename).toBe('linearbits-interview-cheat-sheet.md');
    expect(content).toContain('Off-by-one when lo === hi');
    expect(content).toContain('Watch integer overflow');
  });

  it('Feature #50a: InterviewMnemonicPresets loads CS mnemonics into PegSpeller with interview cues', () => {
    function Harness() {
      const [preset, setPreset] = useState<{ value: string; nonce: number } | undefined>(undefined);
      return (
        <MemoryAlphabetLocaleProvider language="en">
          <InterviewMnemonicPresets
            onSelectPreset={(value) =>
              setPreset((prev) => ({ value, nonce: (prev?.nonce ?? 0) + 1 }))
            }
          />
          <PegSpeller choices={{}} onSelect={vi.fn()} presetWord={preset} />
        </MemoryAlphabetLocaleProvider>
      );
    }

    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'SOLID' }));
    expect(screen.getByText(/Single Responsibility/)).toBeTruthy();
    expect((screen.getByLabelText('Spell it out') as HTMLInputElement).value).toBe('SOLID');
  });

  it('Feature #50b: AI Coach includes Bar-Raiser & Staff Interviewer prompt pack', () => {
    const ids = COACH_PROMPTS.map((prompt) => prompt.id);
    expect(ids).toContain('bar-raiser-griller');
    expect(ids).toContain('staff-design-probe');
    expect(ids).toContain('behavioral-bar-raiser');
  });

  it('Polish: MemoryCanvas renders semantic flow grid without ReactFlow and fires onOpen', () => {
    const onOpen = vi.fn();
    render(
      <MemoryCanvas
        groups={[
          {
            id: 'grammar',
            label: 'Grammar',
            summary: 'Core rules',
            href: '/learn/memory#grammar',
            image: '/img/a.webp',
            icon: BookOpenIcon,
            entries: [],
          },
          {
            id: 'rooms',
            label: 'Rooms',
            summary: 'Walkable scenes',
            href: '/learn/memory/rooms',
            image: '/img/b.webp',
            icon: BookOpenIcon,
            entries: [],
          },
        ]}
        onOpen={onOpen}
      />,
    );

    expect(screen.getByText('2 collections')).toBeTruthy();
    fireEvent.click(screen.getByRole('link', { name: 'Explore Rooms' }));
    expect(onOpen).toHaveBeenCalledWith('/learn/memory/rooms');
  });

  it('Polish: PatternVerseGallery cards offer direct practice and memory room launch buttons', () => {
    render(<PatternVerseGallery />);
    expect(screen.getByRole('button', { name: /Practice Strings/i })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /Walk room/i }).length).toBeGreaterThan(0);
  });

  it('Polish: MindMapsAtlasView persists recall completion and displays Recalled badge on overview', () => {
    const { rerender } = render(<MindMapsAtlasView activeMapId="arrays" onSelectMap={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Recall mode' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reveal all' }));

    rerender(<MindMapsAtlasView activeMapId={undefined} onSelectMap={vi.fn()} />);
    expect(screen.getByText('Recalled')).toBeTruthy();
    expect(screen.getByText(/1\/\d+ recalled/)).toBeTruthy();
  });
});
