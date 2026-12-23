import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import { PanelNodeBodySlot, registerPanelNodeBodyRenderer } from './panelNodeRegistry';

describe('panelNodeRegistry', () => {
  it('throws in DEV when renderer is not registered', () => {
    const runtime = createTestRuntime();
    vi.stubEnv('DEV', true);
    expect(() =>
      renderToStaticMarkup(
        createElement(RuntimeProvider, {
          runtime,
          children: createElement(PanelNodeBodySlot, {} as never),
        }),
      ),
    ).toThrow('PanelNodeBody renderer not registered');
    vi.unstubAllEnvs();
  });

  it('renders registered renderer', () => {
    const runtime = createTestRuntime();
    function StubBody() {
      return createElement('span', { 'data-testid': 'stub' }, 'ok');
    }
    registerPanelNodeBodyRenderer(StubBody, runtime);
    const html = renderToStaticMarkup(
      createElement(RuntimeProvider, {
        runtime,
        children: createElement(PanelNodeBodySlot, {} as never),
      }),
    );
    expect(html).toContain('ok');
  });
});
