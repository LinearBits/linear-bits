/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { YouTubeStudioAIGenerateResponse, YouTubeStudioAIStatus } from './articleStudioApi';
import { StudioAICopilot } from './StudioAICopilot';

const api = vi.hoisted(() => ({
  fetchStudioAIStatus: vi.fn(),
  generateWithStudioAI: vi.fn(),
  saveStudioAIConfig: vi.fn(),
}));
vi.mock('./articleStudioApi', () => api);
vi.mock('@/lib/telemetry/crashReporter', () => ({ reportCrash: vi.fn() }));

const STATUS: YouTubeStudioAIStatus = {
  configured: true,
  serverConfigured: true,
  profileConfigured: false,
  sessionConfigured: false,
  provider: 'openai',
  activeModel: 'gpt-4o',
  availableModels: ['gpt-4o', 'gpt-4o-mini'],
};

const RESULT: YouTubeStudioAIGenerateResponse = {
  action: 'article_copilot',
  source: 'openai',
  provider: 'openai',
  model: 'gpt-4o',
  title: 'A sharper road',
  subtitle: '',
  transcript: '',
  articleBody: '',
  summary: '',
  keyConcept: '',
  youtubeDesc: '',
  thumbnailIdea: '',
  hooks: [],
  titles: [],
  shorts: [],
  tags: [],
  reviewNotes: ['Name the source for stop 3.'],
  generatedAt: '2026-12-02T09:00:00Z',
};

const ARTICLE = {
  slug: 'why-you-remember-the-road',
  title: 'Why you remember the road',
  markdown: '# Why you remember the road',
  category: 'Memory',
};

function renderCopilot() {
  return render(
    <StudioAICopilot
      open
      onClose={vi.fn()}
      initialAction="article_copilot"
      articleContext={ARTICLE}
    />,
  );
}

describe('Studio AI copilot', () => {
  beforeEach(() => {
    api.fetchStudioAIStatus.mockResolvedValue(STATUS);
    api.generateWithStudioAI.mockResolvedValue(RESULT);
  });
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it('opens on the article it was asked about and generates on Ctrl+Enter', async () => {
    renderCopilot();
    expect(screen.getByRole('dialog', { name: 'AI copilot' })).toBeTruthy();
    expect(
      screen.getByRole('heading', { name: 'Working on “Why you remember the road”' }),
    ).toBeTruthy();
    expect(await screen.findByText(/Connected to OpenAI \(gpt-4o\)/)).toBeTruthy();

    const instructions = screen.getByLabelText('Custom AI prompt instructions');
    fireEvent.change(instructions, { target: { value: 'Shorter sentences' } });
    fireEvent.keyDown(instructions, { key: 'Enter' });
    expect(api.generateWithStudioAI).not.toHaveBeenCalled();
    fireEvent.keyDown(instructions, { key: 'Enter', ctrlKey: true });

    expect(api.generateWithStudioAI).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'article_copilot',
        title: ARTICLE.title,
        articleMarkdown: ARTICLE.markdown,
        customPrompt: 'Shorter sentences',
      }),
      undefined,
    );
    expect(await screen.findByTestId('ai-copilot-result-pane')).toBeTruthy();
    expect(screen.getByText(/Name the source for stop 3\./)).toBeTruthy();
  });

  it('keeps the copilot working when a result cannot be drawn', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    api.generateWithStudioAI.mockResolvedValue({
      ...RESULT,
      reviewNotes: 'not a list' as unknown as string[],
    });
    renderCopilot();
    fireEvent.click(screen.getByTestId('run-openai-generate-btn'));

    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toContain('Could not show the AI result.'),
    );
    expect(screen.getByTestId('run-openai-generate-btn')).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'AI copilot' })).toBeTruthy();
  });
});
