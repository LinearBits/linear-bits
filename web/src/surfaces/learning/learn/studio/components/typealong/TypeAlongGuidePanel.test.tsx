/**
 * @vitest-environment happy-dom
 */
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const echoes = vi.hoisted(() => ({ renders: 0 }));
vi.mock('./TypeAlongEchoesPanel', () => ({
  TypeAlongEchoesSection: ({ sessionId }: { sessionId: string }) => {
    echoes.renders += 1;
    return <div data-testid="echoes" data-session={sessionId} />;
  },
}));

import { dispatchKey, disposeSession, ensureSession } from '@/store/typealong/typeAlongSession';
import { TypeAlongGuidePanel } from './TypeAlongGuidePanel';

const ID = 'guide-panel-test';

afterEach(() => {
  cleanup();
  disposeSession(ID);
  echoes.renders = 0;
});

describe('TypeAlongGuidePanel', () => {
  it('renders nothing without a session', () => {
    const { container } = render(<TypeAlongGuidePanel sessionId={ID} />);
    expect(container.innerHTML).toBe('');
    expect(echoes.renders).toBe(0);
  });

  it('hosts only the echoes section and does not re-render on keystrokes', () => {
    ensureSession(ID, {
      reference: 'func add(a, b int) int {\n\treturn a + b\n}\n',
      lang: 'go',
      itemId: 'add',
      langIdx: 0,
      tags: undefined,
      timeLabel: undefined,
      spaceLabel: undefined,
      difficulty: undefined,
    });
    const { container, getByTestId } = render(<TypeAlongGuidePanel sessionId={ID} />);
    const guide = container.querySelector('.tal-guide');
    expect(guide?.classList.contains('tal-guide--echoes-only')).toBe(true);
    expect(guide?.children.length).toBe(1);
    expect(getByTestId('echoes').getAttribute('data-session')).toBe(ID);
    expect(echoes.renders).toBe(1);

    for (const key of ['f', 'u', 'n']) {
      act(() => {
        dispatchKey(ID, key);
      });
    }
    // The panel only selects "session exists" — the caret moving is not its business.
    expect(echoes.renders).toBe(1);
  });
});
