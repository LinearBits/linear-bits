import { afterAll, afterEach, beforeAll } from 'vitest';
import { http, HttpResponse, type RequestHandler } from 'msw';
import { setupServer } from 'msw/node';

export { http, HttpResponse };

/**
 * Shared MSW lifecycle helper for Vitest unit and component tests across
 * Learn, ERP, and Jobs. Fails loudly on unexpected outbound requests instead
 * of silently passing or requiring brittle `vi.stubGlobal('fetch', ...)` mocks.
 */
export function useMswServer(...initialHandlers: RequestHandler[]) {
  const server = setupServer(...initialHandlers);

  beforeAll(() => {
    server.listen({ onUnhandledRequest: 'error' });
  });

  afterEach(() => {
    server.resetHandlers();
  });

  afterAll(() => {
    server.close();
  });

  return server;
}
