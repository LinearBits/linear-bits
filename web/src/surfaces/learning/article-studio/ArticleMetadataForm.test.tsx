/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const suggestions = vi.hoisted(() => ({
  tags: [] as string[],
  calls: [] as [string, readonly string[], string][],
}));
vi.mock('@/hooks/useAutotagSuggestions', () => ({
  useTagFieldSuggestions: (title: string, body: readonly string[], field: string) => {
    suggestions.calls.push([title, body, field]);
    return { tags: suggestions.tags, append: (tag: string) => `${field}, ${tag}` };
  },
  AutotagMlBadge: () => <span data-ml-badge="">ML</span>,
}));

import { ArticleMetadataForm, type ArticleMetadataFormProps } from './ArticleMetadataForm';

function props(overrides: Partial<ArticleMetadataFormProps> = {}): ArticleMetadataFormProps {
  const noop = vi.fn();
  return {
    readingMinutes: 6,
    sceneCount: 2,
    title: 'Two Sum, remembered',
    onTitleChange: noop,
    slug: 'two-sum',
    onSlugChange: noop,
    seriesId: 'arrays',
    onSeriesIdChange: noop,
    part: 1,
    onPartChange: noop,
    category: 'Arrays',
    onCategoryChange: noop,
    date: '2026-11-02',
    onDateChange: noop,
    dek: 'A complement lookup in a hash map.',
    onDekChange: noop,
    question: 'Why does one pass suffice?',
    onQuestionChange: noop,
    bigIdea: 'Store what you have seen.',
    onBigIdeaChange: noop,
    tagsInput: 'arrays',
    onTagsInputChange: noop,
    coverRoom: '',
    onCoverRoomChange: noop,
    coverLead: 'tya',
    onCoverLeadChange: noop,
    coverSupport: [],
    onToggleCoverSupport: noop,
    coverGlimpses: [],
    onToggleCoverGlimpse: noop,
    coverSrc: '',
    onCoverSrcChange: noop,
    coverAlt: '',
    onCoverAltChange: noop,
    coverProbe: '',
    onCoverProbeChange: noop,
    video: '',
    onVideoChange: noop,
    ...overrides,
  };
}

afterEach(() => {
  cleanup();
  suggestions.tags = [];
  suggestions.calls.length = 0;
});

describe('ArticleMetadataForm tag suggestions', () => {
  it('reads the title and argument prose, and appends a picked tag to the field', () => {
    suggestions.tags = ['hash-map'];
    const onTagsInputChange = vi.fn();
    render(<ArticleMetadataForm {...props({ onTagsInputChange })} />);

    expect(suggestions.calls.at(-1)).toEqual([
      'Two Sum, remembered',
      [
        'A complement lookup in a hash map.',
        'Why does one pass suffice?',
        'Store what you have seen.',
      ],
      'arrays',
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Add suggested tag hash-map' }));
    expect(onTagsInputChange).toHaveBeenCalledWith('arrays, hash-map');
  });

  it('shows no suggestion row when the model offers nothing', () => {
    render(<ArticleMetadataForm {...props()} />);
    expect(screen.queryByRole('group', { name: 'Suggested topic tags' })).toBeNull();
  });
});
