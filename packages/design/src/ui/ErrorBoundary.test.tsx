import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ErrorBoundary } from './ErrorBoundary';

function Boom({ explode }: { readonly explode: boolean }) {
  if (explode) throw new Error('boom-render');
  return <div>healthy child</div>;
}

describe('ErrorBoundary', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders fallback, reports error via onError, and recovers via reset()', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const onError = vi.fn();
    const onReset = vi.fn();
    let explode = true;

    const { rerender } = render(
      <ErrorBoundary
        onError={onError}
        onReset={onReset}
        fallback={({ error, reset }) => (
          <div>
            <span>caught: {error.message}</span>
            <button
              tabIndex={0}
              type="button"
              onClick={() => {
                explode = false;
                reset();
              }}
            >
              Retry
            </button>
          </div>
        )}
      >
        <Boom explode={explode} />
      </ErrorBoundary>,
    );

    expect(screen.getByText('caught: boom-render')).toBeTruthy();
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError.mock.calls[0]?.[0]).toBeInstanceOf(Error);

    rerender(
      <ErrorBoundary
        onError={onError}
        onReset={onReset}
        fallback={({ error, reset }) => (
          <div>
            <span>caught: {error.message}</span>
            <button tabIndex={0} type="button" onClick={reset}>
              Retry
            </button>
          </div>
        )}
      >
        <Boom explode={false} />
      </ErrorBoundary>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(screen.getByText('healthy child')).toBeTruthy();
    expect(onReset).toHaveBeenCalledTimes(1);
  });

  it('clears the error automatically when resetKeys change', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const onReset = vi.fn();

    const { rerender } = render(
      <ErrorBoundary resetKeys={['room-a']} onReset={onReset} fallback={<div>failed</div>}>
        <Boom explode={true} />
      </ErrorBoundary>,
    );
    expect(screen.getByText('failed')).toBeTruthy();

    rerender(
      <ErrorBoundary resetKeys={['room-b']} onReset={onReset} fallback={<div>failed</div>}>
        <Boom explode={false} />
      </ErrorBoundary>,
    );
    expect(screen.getByText('healthy child')).toBeTruthy();
    expect(onReset).toHaveBeenCalledTimes(1);
  });
});
