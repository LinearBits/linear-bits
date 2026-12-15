import { describe, expect, it } from 'vitest';
import { resolveAdminEnvironment } from './adminEnvironment';

describe('resolveAdminEnvironment', () => {
  it.each([
    ['localhost', 'local'],
    ['app.localhost', 'local'],
    ['127.0.0.1', 'local'],
    ['[::1]', 'local'],
    ['linear-pad-learning-hub-development.up.railway.app', 'dev'],
    ['staging.linearbits.com', 'staging'],
    ['pr-12.preview.linearbits.com', 'preview'],
    ['linearbits.com', 'production'],
    ['www.linearbits.com', 'production'],
  ])('%s is %s', (host, id) => {
    expect(resolveAdminEnvironment(host).id).toBe(id);
  });

  it('marks production with the alarm tone', () => {
    expect(resolveAdminEnvironment('linearbits.com').tone).toBe('bad');
    expect(resolveAdminEnvironment('localhost').tone).toBe('muted');
    expect(resolveAdminEnvironment('dev.linearbits.com').tone).toBe('warn');
  });
});
