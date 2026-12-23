/**
 * @vitest-environment happy-dom
 */
import { act, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { CodePiece } from './code/index';
import { CodeBlueprintOverlay } from './CodeBlueprintOverlay';

const PIECES: CodePiece[] = [{ id: 'a', code: 'first', role: 'body' }];

function Harness({ open }: { open: boolean }) {
  return (
    <>
      <button tabIndex={0} type="button" data-testid="trigger">
        Show blueprint (B)
      </button>
      {open && <CodeBlueprintOverlay pieces={PIECES} lang="go" onClose={() => {}} />}
    </>
  );
}

describe('CodeBlueprintOverlay focus', () => {
  it('focuses Close on open and returns focus to the trigger on close', () => {
    const { getByTestId, rerender } = render(<Harness open={false} />);
    const trigger = getByTestId('trigger');
    act(() => trigger.focus());

    rerender(<Harness open />);
    expect(document.activeElement?.className).toContain('code-blueprint-close');

    rerender(<Harness open={false} />);
    expect(document.activeElement).toBe(trigger);
  });
});
