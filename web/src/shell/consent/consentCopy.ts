/**
 * The one wording of the consent ask.
 *
 * It is rendered twice: by the React banner, and by hand in index.html so the
 * question is answerable before the bundle arrives. HTML cannot import this, so
 * the boot copy is a manual mirror — consentCopy.test.ts fails when they drift.
 *
 * Whatever this promises is exactly what accepting grants. The bootstrap grants
 * `analytics_storage`, `ad_storage` and `ad_user_data` together, so analytics
 * and ad measurement are named here; `ad_personalization` stays denied.
 */
export const CONSENT_BANNER_BODY =
  'We use cookies for analytics and ad measurement to improve LinearBits.';

export const CONSENT_POLICY_LINK_LABEL = 'Cookie policy';
