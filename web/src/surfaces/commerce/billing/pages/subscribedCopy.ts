/** Copy for `/subscribed` — the confirmed-Pro landing after plan checkout. */
export const SUBSCRIBED_COPY = {
  title: 'Subscription · LinearBits',
  checkingTitle: 'Confirming your plan',
  checkingBody: 'Stripe is finishing the handoff. This usually takes a few seconds.',
  confirmedEyebrow: 'Pro is on',
  confirmedTitle: 'Your learning now follows you to every device.',
  confirmedBody:
    'Progress, notes, and plans now save to your account, and hosted runs and debug traces are on. Your plan may take a moment to show on every screen.',
  resumeCta: 'Continue where you left off',
  onboardingCta: 'Finish getting started',
  learnCta: 'Open Learn',
  startHeading: 'Try these first',
  allFeatures: 'See all Pro features',
  unconfirmedTitle: 'We could not confirm that payment yet',
  idleEyebrow: 'Plan status',
  idleTitle: 'Looking for your plan?',
  idleBody:
    'If you just subscribed, sign in with the account you used at checkout. Your plan may take a moment to appear.',
  idleSignedInBody:
    'If you just subscribed, your plan may take a moment to appear. Check your billing details or reload this page.',
  alreadyProTitle: 'Your Pro plan is already on.',
  alreadyProBody:
    'Checkout already landed on this account. Your learning saves to it on every device — open Learn to keep going.',
  signInCta: 'Sign in',
  profileCta: 'Manage billing',
} as const;

/**
 * The confirmed body with the plan's run allowances from the catalog
 * ("500 hosted runs and 200 debug traces a day"); the numberless copy without them.
 */
export function subscribedConfirmedBody(limits: string | null): string {
  if (!limits) return SUBSCRIBED_COPY.confirmedBody;
  return `Progress, notes, and plans now save to your account, with ${limits} on the hosted runner. Your plan may take a moment to show on every screen.`;
}
