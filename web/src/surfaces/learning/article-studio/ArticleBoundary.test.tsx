/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { reportCrash } from '@/lib/telemetry/crashReporter';
import { ArticleBoundary } from './ArticleBoundary';
import { SimulatorUnitView } from './SimulatorUnitView';
import { DEFAULT_SIMULATOR_ID } from './simulatorStack';

vi.mock('@/lib/telemetry/crashReporter', () => ({ reportCrash: vi.fn() }));
vi.mock('@/components/shared/surfaceSlots', () => ({
  AddToBoardButton: () => null,
  OrbitDiscussion: () => null,
}));

const crash = vi.hoisted(() => ({ region: false, engine: false }));
vi.mock('./simulators/SimulatorEngine', () => ({
  SimulatorEngine: () => {
    if (crash.engine) throw new Error('The engine divided by zero');
    return <p>Simulation drawn</p>;
  },
}));

function Region() {
  if (crash.region) throw new Error('The chart could not lay out');
  return <p>Chart drawn</p>;
}

function ControlledRegion() {
  if (crash.region) throw new Error('The chart could not lay out');
  return (
    <button tabIndex={0} type="button">
      Zoom the chart
    </button>
  );
}

describe('ArticleBoundary', () => {
  beforeEach(() => {
    crash.region = false;
    crash.engine = false;
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('keeps a crashing region to itself and draws it again on Try again', () => {
    crash.region = true;
    render(
      <div>
        <p>The rest of the article</p>
        <ArticleBoundary what="the chart">
          <Region />
        </ArticleBoundary>
      </div>,
    );
    expect(screen.getByRole('alert').textContent).toContain('Could not show the chart.');
    expect(screen.getByText('The rest of the article')).toBeTruthy();
    expect(reportCrash).toHaveBeenCalledWith(
      expect.any(Error),
      expect.objectContaining({ where: 'article-studio', tags: { panel: 'the chart' } }),
    );

    crash.region = false;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByText('Chart drawn')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('moves focus to Try again only when the crash took the focused control', () => {
    const view = render(
      <ArticleBoundary what="the chart">
        <ControlledRegion />
      </ArticleBoundary>,
    );
    screen.getByRole('button', { name: 'Zoom the chart' }).focus();
    crash.region = true;
    view.rerender(
      <ArticleBoundary what="the chart">
        <ControlledRegion />
      </ArticleBoundary>,
    );
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Try again' }));
    cleanup();

    crash.region = false;
    const quiet = render(
      <ArticleBoundary what="the chart">
        <ControlledRegion />
      </ArticleBoundary>,
    );
    (document.activeElement as HTMLElement | null)?.blur();
    crash.region = true;
    quiet.rerender(
      <ArticleBoundary what="the chart">
        <ControlledRegion />
      </ArticleBoundary>,
    );
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(document.activeElement).toBe(document.body);
  });

  it('puts focus back inside the region after a retry', () => {
    crash.region = true;
    render(
      <section>
        <button tabIndex={0} type="button">
          Before the chart
        </button>
        <ArticleBoundary what="the chart">
          <ControlledRegion />
        </ArticleBoundary>
        <button tabIndex={0} type="button">
          After the chart
        </button>
      </section>,
    );
    const retry = screen.getByRole('button', { name: 'Try again' });
    retry.focus();

    crash.region = false;
    fireEvent.click(retry);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Zoom the chart' }));
  });

  it('focuses the region’s parent after a retry when the region has no control', () => {
    crash.region = true;
    render(
      <section data-testid="chart-slot">
        <ArticleBoundary what="the chart">
          <Region />
        </ArticleBoundary>
      </section>,
    );
    const retry = screen.getByRole('button', { name: 'Try again' });
    retry.focus();

    crash.region = false;
    fireEvent.click(retry);
    expect(screen.getByText('Chart drawn')).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByTestId('chart-slot'));
  });

  it('leaves focus alone after a retry started from elsewhere', () => {
    crash.region = true;
    render(
      <section>
        <button tabIndex={0} type="button">
          Elsewhere
        </button>
        <ArticleBoundary what="the chart">
          <ControlledRegion />
        </ArticleBoundary>
      </section>,
    );
    const elsewhere = screen.getByRole('button', { name: 'Elsewhere' });
    elsewhere.focus();

    crash.region = false;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(document.activeElement).toBe(elsewhere);
  });

  it('clears itself when what it shows changes', () => {
    crash.region = true;
    const view = render(
      <ArticleBoundary what="the chart" resetKeys={['first']}>
        <Region />
      </ArticleBoundary>,
    );
    expect(screen.getByRole('alert')).toBeTruthy();

    crash.region = false;
    view.rerender(
      <ArticleBoundary what="the chart" resetKeys={['second']}>
        <Region />
      </ArticleBoundary>,
    );
    expect(screen.getByText('Chart drawn')).toBeTruthy();
  });

  it('keeps a simulator’s controls when its simulation fails, and recovers on the next change', () => {
    crash.engine = true;
    render(<SimulatorUnitView simulatorId={DEFAULT_SIMULATOR_ID} />);
    expect(screen.getByRole('alert').textContent).toContain('Could not show this simulation.');
    const sliders = screen.getAllByRole('slider');
    expect(sliders.length).toBeGreaterThan(0);

    crash.engine = false;
    const slider = sliders[0] as HTMLInputElement;
    const next = Number(slider.value) === Number(slider.max) ? slider.min : slider.max;
    fireEvent.change(slider, { target: { value: next } });
    expect(screen.getByText('Simulation drawn')).toBeTruthy();
  });
});
