/** User-facing copy for plans, sessions, billing, and interview flows. */

export type SessionErrorKind = 'generate' | 'save';

export const learnErrors = {
  session: {
    generateFailed: 'Couldn’t build a session. Try again.',
    saveFailed: 'Couldn’t save the session. Try again.',
    openFailed: 'The session was saved, but it couldn’t be opened. Try again.',
    offlineProblems: 'These problems aren’t available offline yet. Try again.',
    forKind(kind: SessionErrorKind): string {
      return kind === 'save' ? learnErrors.session.saveFailed : learnErrors.session.generateFailed;
    },
  },
  plans: {
    loadFailed: 'Couldn’t load Practice. Try again.',
    saveFailed: 'Couldn’t save that plan. Try again.',
    deleteFailed: 'Couldn’t delete that plan. Try again.',
  },
  billing: {
    /**
     * Shown to a prospective buyer on the public pricing page and landing page.
     * It used to read "Check Stripe configuration" — an instruction for us, not
     * for them, and one that tells a stranger our payment provider is misconfigured.
     * The operator signal for this lives in the crash report, not in the buyer's alert.
     */
    checkoutFailed: 'Couldn’t start checkout. Please try again in a moment.',
    /** 409: a past_due/unpaid subscriber's renewal is fixed in the portal, not by a second checkout. */
    alreadySubscribed:
      'You already have a subscription — open Manage billing on your profile to update or change it.',
    pricingChanged: 'Pricing changed. Review the updated price and try checkout again.',
    portalFailed: 'Couldn’t open the billing portal. Please try again in a moment.',
    creditsAdded: 'Credits added to your account.',
    subscriptionUpdated: 'Subscription updated — your plan may take a moment to refresh.',
    checkoutUnconfirmed:
      'We couldn’t confirm a billing change yet. If you just paid, give it a moment and reload.',
    /**
     * Stripe retries a failed charge for a couple of weeks before giving up. Say
     * that plainly — a subscriber who thinks access is already gone churns on the
     * spot, and one who is told nothing finds out when the account downgrades.
     */
    pastDue:
      'Your last payment failed. Update your payment method to keep Pro — we retry for about two weeks before the plan ends.',
    unpaid:
      'Your subscription is unpaid and Pro features are switched off. Update your payment method to restore access.',
    incomplete:
      'Checkout did not finish. Open Manage billing to complete payment and activate Pro.',
    incompleteExpired:
      'Checkout expired before payment completed. Start checkout again to subscribe.',
    paused: 'Your subscription is paused. Open Manage billing to resume Pro.',
  },
  interview: {
    /** "on the server" told the candidate which of our machines failed; they only
     * need to know the interview didn't end and that retrying is the move. */
    endFailed: 'Could not end the interview. Try again.',
    roomStartFailed: 'Could not start the interview room. Try again.',
  },
} as const;
