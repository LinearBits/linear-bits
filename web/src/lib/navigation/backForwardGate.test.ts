/**
 * @vitest-environment happy-dom
 */
import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import { installBackForwardGate, onBackForward } from './backForwardGate';

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

it('lets a guard added after the router hide a Back step from it', () => {
  cleanups.push(installBackForwardGate());
  const router = vi.fn();
  window.addEventListener('popstate', router);
  cleanups.push(() => window.removeEventListener('popstate', router));
  let dirty = true;
  const hold = vi.fn(() => dirty);
  const release = onBackForward(hold);

  window.dispatchEvent(new PopStateEvent('popstate'));
  expect(hold).toHaveBeenCalledTimes(1);
  expect(router).not.toHaveBeenCalled();

  dirty = false;
  window.dispatchEvent(new PopStateEvent('popstate'));
  expect(router).toHaveBeenCalledTimes(1);

  release();
  window.dispatchEvent(new PopStateEvent('popstate'));
  expect(hold).toHaveBeenCalledTimes(2);
});

it('is installed at startup before the app renders', () => {
  const main = readFileSync('src/main.tsx', 'utf8');
  const install = main.indexOf('\ninstallBackForwardGate();');
  expect(install).toBeGreaterThan(0);
  expect(install).toBeLessThan(main.indexOf('ReactDOM.createRoot('));
});
