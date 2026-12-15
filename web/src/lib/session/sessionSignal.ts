/**
 * Re-export of the shared session-unauthorized signal.
 *
 * The canonical implementation lives in `@linearbits/shared/api` so that both
 * HTTP stacks that share the pad session cookie — this app's
 * `platformClient.ts` and the shared `client.ts` used by admin and the billing
 * provider — publish 401s onto the same listener set. `useSessionIntegrity`
 * subscribes once here and reacts to a 401 from either stack the same way.
 * See `packages/shared/src/api/sessionSignal.ts` for the full contract.
 */
export {
  publishSessionUnauthorized,
  resetSessionSignalForTests,
  subscribeSessionUnauthorized,
} from '@linearbits/shared/api';
