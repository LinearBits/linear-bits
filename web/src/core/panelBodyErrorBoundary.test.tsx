/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PanelBodyErrorBoundary } from './panelBodyErrorBoundary';

const reportCrash = vi.hoisted(() => vi.fn());
vi.mock('@/lib/telemetry/crashReporter', () => ({ reportCrash }));

const reloadOnceForStaleChunk = vi.hoisted(() => vi.fn(() => false));
vi.mock('@/lib/runtime/staleChunkRecovery', () => ({ reloadOnceForStaleChunk }));

function Boom(): never {
  throw new Error('panel exploded');
}

describe('PanelBodyErrorBoundary', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    reportCrash.mockClear();
    reloadOnceForStaleChunk.mockReset();
    reloadOnceForStaleChunk.mockReturnValue(false);
  });

  it('logs the crash in production builds, not only in DEV', () => {
    vi.stubEnv('DEV', false);
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

    render(
      <PanelBodyErrorBoundary resetKey="node-1">
        <Boom />
      </PanelBodyErrorBoundary>,
    );

    expect(screen.getByRole('alert')).toBeTruthy();
    expect(spy.mock.calls.some((args) => args[0] === 'Panel body crashed:')).toBe(true);
  });

  it('reports the crash with the panel that died', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    render(
      <PanelBodyErrorBoundary resetKey="node-7">
        <Boom />
      </PanelBodyErrorBoundary>,
    );

    expect(reportCrash).toHaveBeenCalledTimes(1);
    const [error, context] = reportCrash.mock.calls[0] as [Error, Record<string, unknown>];
    expect(error.message).toBe('panel exploded');
    expect(context).toMatchObject({ where: 'panel-body', tags: { panel: 'node-7' } });
  });

  it('asks stale-chunk recovery to reload when a hashed panel body 404s', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    reloadOnceForStaleChunk.mockReturnValue(true);

    function MissingChunk(): never {
      throw new TypeError('Failed to fetch dynamically imported module: /assets/prep-old.js');
    }

    render(
      <PanelBodyErrorBoundary resetKey="prep">
        <MissingChunk />
      </PanelBodyErrorBoundary>,
    );

    expect(reloadOnceForStaleChunk).toHaveBeenCalledWith(
      expect.objectContaining({ message: expect.stringContaining('dynamically imported module') }),
    );
  });
});
