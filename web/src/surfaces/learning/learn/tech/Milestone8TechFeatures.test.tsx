/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { TECH_SKILLS } from '@/content/techSkills.data';
import {
  getMultiScratches,
  resetMultiScratchesForTests,
} from '@/store/persistence/multiScratchStore';
import { isQuickScratchOpen, resetQuickScratchForTests } from '@/store/learn/quickScratchStore';
import { normalizeHubMode, TechHubModeBar } from './TechHubModeBar';
import { TechHubToolPanel } from './TechEncyclopediaTools';
import { CapacityEstimatorPanel } from './CapacityEstimatorPanel';
import { SystemDesignBlueprintBuilder } from './SystemDesignBlueprintBuilder';
import { OralAnswerTimer } from './OralAnswerTimer';
import { SkillInterviewCheatCard } from './SkillInterviewCheatCard';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  resetMultiScratchesForTests();
  resetQuickScratchForTests();
});

describe('Milestone 8 — Tech Encyclopedia & System Design features (#44–#47)', () => {
  it('normalizes capacity and blueprint hub modes and exposes both tabs in TechHubModeBar', () => {
    expect(normalizeHubMode('capacity')).toBe('capacity');
    expect(normalizeHubMode('blueprint')).toBe('blueprint');

    const onModeChange = vi.fn();
    render(<TechHubModeBar mode="capacity" dueCount={0} onModeChange={onModeChange} />);
    expect(screen.getByRole('tab', { name: /Capacity Math/i })).toBeTruthy();
    const blueprintTab = screen.getByRole('tab', { name: /Design Blueprint/i });
    fireEvent.click(blueprintTab);
    expect(onModeChange).toHaveBeenCalledWith('blueprint');
  });

  it('Feature #44: CapacityEstimatorPanel switches presets, recalculates, and copies Markdown', () => {
    const onCopyText = vi.fn();
    render(<CapacityEstimatorPanel onCopyText={onCopyText} copied={false} />);

    expect(screen.getByText('Back-of-the-Envelope Capacity Estimator')).toBeTruthy();
    expect(screen.getByText('Latency Numbers Every Engineer Should Know')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Real-Time Chat' }));
    const dauInput = screen.getByLabelText(/Daily active users/i) as HTMLInputElement;
    expect(dauInput.value).toBe('40');

    fireEvent.change(dauInput, { target: { value: '120' } });
    fireEvent.click(screen.getByRole('button', { name: /Copy Markdown/i }));
    expect(onCopyText).toHaveBeenCalledTimes(1);
    expect(onCopyText.mock.calls[0]![0]).toContain('# Capacity Estimate — Real-Time Chat');
    expect(onCopyText.mock.calls[0]![0]).toContain('DAU: 120M');
  });

  it('Feature #44 & #45: TechHubToolPanel mounts capacity and blueprint modes', () => {
    const onCopyText = vi.fn();
    const { rerender } = render(
      <TechHubToolPanel
        mode="capacity"
        skills={TECH_SKILLS.slice(0, 5)}
        onSelectSkill={vi.fn()}
        onCopyText={onCopyText}
        copied={false}
      />,
    );
    expect(screen.getByTestId('capacity-estimator-panel')).toBeTruthy();

    rerender(
      <TechHubToolPanel
        mode="blueprint"
        skills={TECH_SKILLS.slice(0, 5)}
        onSelectSkill={vi.fn()}
        onCopyText={onCopyText}
        copied={false}
      />,
    );
    expect(screen.getByTestId('system-design-blueprint-builder')).toBeTruthy();
  });

  it('Feature #45: SystemDesignBlueprintBuilder updates stance, copies Markdown, and opens Quick Scratch', () => {
    const onCopyText = vi.fn();
    render(<SystemDesignBlueprintBuilder onCopyText={onCopyText} copied={false} />);

    fireEvent.click(screen.getByRole('button', { name: 'Real-Time Chat Service' }));
    fireEvent.click(screen.getByRole('button', { name: /Hybrid \(CP writes, AP reads\)/i }));
    fireEvent.click(screen.getByRole('button', { name: /Copy Blueprint/i }));

    expect(onCopyText).toHaveBeenCalledTimes(1);
    const copiedText = onCopyText.mock.calls[0]![0] as string;
    expect(copiedText).toContain('Multi-Device 1:1 & Group Chat Platform');
    expect(copiedText).toContain('Hybrid (CP writes, AP reads)');

    fireEvent.click(screen.getByRole('button', { name: /Open in Scratch/i }));
    expect(isQuickScratchOpen()).toBe(true);
    const created = getMultiScratches().find((item) => item.tags.includes('system-design'));
    expect(created).toBeTruthy();
    expect(created?.type).toBe('markdown');
  });

  it('Feature #46: OralAnswerTimer counts down, tracks overtime, and evaluates 3/3 Senior cues', () => {
    vi.useFakeTimers();
    render(<OralAnswerTimer />);

    expect(screen.getByTestId('oral-timer-clock').textContent).toBe('2:00');
    fireEvent.click(screen.getByRole('button', { name: '90s' }));
    expect(screen.getByTestId('oral-timer-clock').textContent).toBe('1:30');

    fireEvent.click(screen.getByRole('button', { name: /Start timer/i }));
    act(() => {
      vi.advanceTimersByTime(92_000);
    });
    expect(screen.getByTestId('oral-timer-clock').textContent).toBe('+0:02 over');

    fireEvent.click(screen.getByRole('button', { name: /Reset spoken timer/i }));
    expect(screen.getByTestId('oral-timer-clock').textContent).toBe('1:30');

    fireEvent.click(screen.getByRole('button', { name: 'Named trade-offs' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cited failure mode' }));
    expect(screen.queryByText('3/3 Senior bar met')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Prod example' }));
    expect(screen.getByText('3/3 Senior bar met')).toBeTruthy();
  });

  it('Feature #47: SkillInterviewCheatCard expands refresher boundaries and copies 60s brief', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    const pg = TECH_SKILLS.find((skill) => skill.id === 'postgresql') ?? TECH_SKILLS[0]!;
    render(<SkillInterviewCheatCard skill={pg} />);

    expect(screen.getByTestId('skill-interview-cheat-card')).toBeTruthy();
    expect(screen.queryByText('Trade-Off Boundaries')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Show refresher/i }));
    expect(screen.getByText('Trade-Off Boundaries')).toBeTruthy();
    expect(screen.getByText('Failure Modes to Mention')).toBeTruthy();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Copy 60s brief/i }));
    });
    expect(writeText).toHaveBeenCalledWith(
      expect.stringContaining(`# 60-Second Interview Refresher — ${pg.name}`),
    );
  });
});
