/**
 * @vitest-environment happy-dom
 */
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./learn-studio.css', () => ({}));
vi.mock('@xyflow/react/dist/style.css', () => ({}));
vi.mock('./course-canvas.css', () => ({}));
vi.mock('@linearbits/code-puzzle/reassemble-puzzle.css', () => ({}));
vi.mock('./assemble-games.css', () => ({}));
vi.mock('./typealong.css', () => ({}));

describe('ensureWorkspaceCss', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('caches learn-studio, canvas, assemble, and typealong loaders (idempotent)', async () => {
    const mod = await import('./ensureWorkspaceCss');
    expect(mod.ensureLearnStudioCssLoaded()).toBe(mod.ensureLearnStudioCssLoaded());
    expect(mod.ensureReactFlowCssLoaded()).toBe(mod.ensureReactFlowCssLoaded());
    expect(mod.ensureCanvasFlowCssLoaded()).toBe(mod.ensureCanvasFlowCssLoaded());
    expect(mod.ensureAssembleCssLoaded()).toBe(mod.ensureAssembleCssLoaded());
    expect(mod.ensureTypeAlongCssLoaded()).toBe(mod.ensureTypeAlongCssLoaded());
    await expect(mod.ensureWorkspaceSurfaceCssLoaded()).resolves.toHaveLength(4);
  });

  it('loads the memory hub independently of workspace canvas CSS', () => {
    const routes = readFileSync('src/shell/routing/routeTable.generated.tsx', 'utf8');
    const memoryLoader = routes.match(/const MemoryHubPage = lazyOf\(([\s\S]*?)\);\n/)?.[1];

    expect(memoryLoader).toContain('prefetchMemoryHubPage');
    expect(memoryLoader).not.toContain("import('@/surfaces/learning/learn/memory/MemoryHubPage')");
    expect(memoryLoader).not.toContain('ensureWorkspaceCss');
    expect(memoryLoader).not.toContain('ensureReactFlowCssLoaded');
  });

  it('retries a transient memoized CSS loader rejection before rejecting the route', async () => {
    const { memoizeCssImport, retryCssImport } = await import('./ensureWorkspaceCss');
    const transient = new Error('chunk fetch failed');
    const load = vi.fn().mockRejectedValueOnce(transient).mockResolvedValueOnce({});
    const memoized = memoizeCssImport(load);

    await expect(retryCssImport(memoized, { attempts: 2, retryDelayMs: 0 })).resolves.toEqual({});
    expect(load).toHaveBeenCalledTimes(2);
  });
});
