import { DOJO_HUB_LABEL, DOJO_PROMISE } from './site';

/** Public name for `/learn/dojo`. */
export const DOJO_HUB_TITLE = DOJO_HUB_LABEL;

export const DOJO_HUB_PROMISE = DOJO_PROMISE;

/** Shown only while Billing Catalog grants games to the Free plan. */
export const DOJO_HUB_FREE_PROMISE =
  'Play every published pattern game free. Results save in this browser; Pro saves them to your account.';

export const DOJO_HUB_BREADCRUMB = [{ name: DOJO_HUB_TITLE, path: '/learn/dojo' }] as const;
