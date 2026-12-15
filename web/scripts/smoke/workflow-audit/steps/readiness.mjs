/**
 * Cold-service preflight: the app, the API, and the code runner all answer
 * before any scenario spends a session on them.
 *
 * It runs first and needs nothing, so a `--only` run of any other step can skip
 * it; when it fails, every later step would fail on the same unreachable
 * service with a far less obvious message.
 */
export const step = {
  id: 'readiness',
  label: 'app, API readiness, runner status',
  needs: [],
  run: (ctx) => verifyServiceReadiness(ctx),
};

async function verifyServiceReadiness({ config, endpoint, request }) {
  const [app, health, ready, runner] = await Promise.all([
    request(config.appUrl),
    request(endpoint(config.apiUrl, '/healthz')),
    request(endpoint(config.apiUrl, '/readyz')),
    request(endpoint(config.appUrl, '/__runner/status')),
  ]);
  if (app.status !== 200) throw new Error(`app answered HTTP ${app.status}`);
  if (health.status !== 200) throw new Error(`/healthz answered HTTP ${health.status}`);
  if (ready.status !== 200) throw new Error(`/readyz answered HTTP ${ready.status}`);
  if (runner.status !== 200 || runner.body?.configured !== true || runner.body?.status !== 'ok') {
    throw new Error(`runner status is unavailable (HTTP ${runner.status})`);
  }
  return 'cold services ready';
}
