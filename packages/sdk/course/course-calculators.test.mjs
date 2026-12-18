import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { Window } from 'happy-dom';
import { describe, expect, it } from 'vitest';

const evaluate = runInNewContext(
  `${readFileSync(new URL('./client/60-workbench-calculators.js', import.meta.url), 'utf8')}\nevaluateCalculator`,
);

describe('Go slice growth learning calculator', () => {
  it.each([
    [8, 9, '8 elements copied'],
    [0, 2, '1 element copied'],
    [8, 8, 'No elements copied'],
  ])(
    'reports actual element copies from capacity %i after %i appends',
    (initialCap, appends, expected) => {
      const result = evaluate({ preset: 'go-slice-growth' }, { initialCap, appends });
      expect(result.metrics.find((metric) => metric.label === 'Backing Reallocations').sub).toBe(
        expected,
      );
    },
  );

  it('renders the one-growth copy count in the generated course client', () => {
    const window = new Window({
      url: 'https://course.test/workbench.html#calculators',
      settings: { enableJavaScriptEvaluation: true },
    });
    window.__LINEAR_COURSE_DATA__ = {
      courseId: 'go',
      toolkit: {
        calculators: [
          {
            title: 'Slice growth',
            preset: 'go-slice-growth',
            inputs: [
              {
                id: 'initialCap',
                label: 'Initial capacity',
                kind: 'range',
                min: 0,
                max: 64,
                defaultValue: 8,
              },
              { id: 'appends', label: 'Appends', kind: 'range', min: 1, max: 64, defaultValue: 9 },
            ],
          },
        ],
      },
    };
    window.document.body.innerHTML = '<main><div data-workbench-mount></div></main>';
    window.eval(readFileSync(new URL('./course-review-client.js', import.meta.url), 'utf8'));
    expect(window.document.querySelector('[data-calc-metrics]').textContent).toContain(
      '8 elements copied',
    );
    window.close();
  });
});

describe('system capacity learning calculator', () => {
  it('retains daily storage precision when calculating annual growth', () => {
    const result = evaluate(
      { preset: 'system-capacity' },
      { dauMillions: 1, writesPerDay: 1, payloadKb: 1 },
    );
    expect(result.metrics[2].value).toBe('0.3 TB/yr');
    expect(result.metrics[2].sub).toBe('0.00093 TB/day raw');
    expect(result.bars[2].ratio).toBeCloseTo(((1_000_000 / 1024 ** 3) * 365) / 500, 10);
  });

  it('derives annual growth and cache memory from the unrounded working set', () => {
    const result = evaluate(
      { preset: 'system-capacity' },
      { dauMillions: 5, writesPerDay: 1, payloadKb: 5 },
    );
    expect(result.metrics[2].value).toBe('8.5 TB/yr');
    expect(result.metrics[3].value).toBe('5 GB');
  });

  it('shows nonzero storage for the minimum inputs in a generated course page', () => {
    const window = new Window({
      url: 'https://course.test/workbench.html#calculators',
      settings: { enableJavaScriptEvaluation: true },
    });
    window.__LINEAR_COURSE_DATA__ = {
      courseId: 'design',
      toolkit: {
        calculators: [
          {
            title: 'System capacity',
            preset: 'system-capacity',
            inputs: ['dauMillions', 'writesPerDay', 'payloadKb'].map((id) => ({
              id,
              label: id,
              kind: 'range',
              min: 1,
              max: 100,
              defaultValue: 1,
            })),
          },
        ],
      },
    };
    window.document.body.innerHTML = '<main><div data-workbench-mount></div></main>';
    window.eval(readFileSync(new URL('./course-review-client.js', import.meta.url), 'utf8'));
    const metrics = window.document.querySelector('[data-calc-metrics]').textContent;
    expect(metrics).toContain('0.3 TB/yr');
    expect(metrics).toContain('0.00093 TB/day raw');
    window.close();
  });
});
