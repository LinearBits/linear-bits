/** Map backend auth error codes/messages to user-facing copy. */
export function formatAuthError(error: string): string {
  switch (error) {
    // What broke — an unreachable or database-less backend — is an operator's
    // problem, and /healthz already reports it through reportRequestFailure and
    // the auth-bootstrap crash report. A stranger at the sign-in form only needs
    // to know it isn't their fault and that waiting is the fix.
    case 'not-configured':
      return 'Accounts are temporarily unavailable. Try again shortly.';
    case 'invalid credentials':
      return 'Password sign-in failed. Check your details, or choose the provider you used to join.';
    // The sign-in field is labeled "Email or username" and accepts either, so
    // naming only the email would be wrong for half the people who see this.
    case 'account not found':
      return 'No account with that email or username. Try signing up instead.';
    // Signup answers one opaque conflict for a taken email or username so it
    // cannot be used to probe which addresses hold an account.
    case 'could not create account with those details':
      return 'We could not create an account with those details. If you already have one, sign in instead.';
    case 'email already registered':
      return 'That email is already registered. Try signing in.';
    case 'username already registered':
      return 'That username is already taken.';
    case 'invalid username':
      return 'Use 3–30 letters, numbers, dots, underscores, or hyphens for your username.';
    case 'invalid identifier':
      return 'Enter a valid email address or username.';
    case 'invalid email':
      return 'Enter a valid email address.';
    case 'password must be at least 8 characters':
      return 'Password must be at least 8 characters.';
    // Bytes are the hashing algorithm's unit, not the reader's. State the limit
    // the password inputs actually enforce with maxLength={72}.
    case 'password must be at most 72 bytes':
      return 'Password must be at most 72 characters.';
    case 'invalid or expired reset link':
      return 'That reset link is invalid or expired. Request a new one.';
    case 'invalid phone number':
      return 'Enter a valid phone number with country code.';
    case 'invalid verification':
      return 'Enter the verification code we sent.';
    case 'invalid or expired code':
    case 'invalid or expired verification':
      return 'That code is invalid or expired. Request a new one.';
    case 'verification temporarily unavailable':
      return 'Too many verification attempts. Wait a few minutes and try again.';
    case 'verification unavailable':
      return 'Phone verification is temporarily unavailable. Please try again.';
    case 'unsupported verification channel':
      return 'That verification method is unavailable. Choose another option.';
    case 'rate limit exceeded':
      return 'Too many sign-in attempts. Wait a few minutes and try again.';
    case 'google sign-in unavailable':
      return 'Google sign-in is unavailable right now.';
    case 'github sign-in unavailable':
      return 'GitHub sign-in is unavailable right now.';
    case 'phone sign-in unavailable':
      return 'Phone sign-in is unavailable right now.';
    case 'sign-in unavailable while impersonating':
      return 'Account connections are unavailable while viewing another user.';
    case 'sessions unavailable':
      return 'Sign-in is temporarily unavailable. Please try again.';
    case 'identity already linked':
      return 'That phone number is already connected to another account.';
    case 'session-cookie-blocked':
      return 'Sign-in could not be saved in this browser. Check cookie settings and try again.';
    // Surfaced by the admin console, which retries the session before showing a
    // sign-in form — an expired session there is a distinct, recoverable state.
    case 'session-expired':
      return 'Your session expired. Sign in again to continue.';
    case 'account suspended':
    case 'account_unavailable':
      return 'This account is suspended. Contact support for help.';
    // OAuth callback code, and the literal message the JSON auth handlers
    // return — both land here so the copy is identical either way.
    // The `signups` kill switch: the JSON refusal and the OAuth callback code.
    case 'signups_paused':
      return 'New accounts are paused right now. If you already have one, sign in instead.';
    case 'account_link_required':
      return 'This email already has an account. Sign in with your password first, then connect this sign-in method.';
    case 'denied':
    case 'google_denied':
      return 'Sign-in was canceled.';
    case 'identity_conflict':
      return 'That account is already connected to another profile.';
    case 'unavailable':
      return 'Social sign-in is unavailable right now.';
    case 'invalid_state':
    case 'invalid_session':
    case 'invalid_code':
    case 'invalid_nonce':
    case 'invalid_oauth_state':
      return 'Sign-in expired or could not be verified. Please try again.';
    case 'exchange_failed':
    case 'google_callback_failed':
      return 'Sign-in could not be completed. Please try again.';
    case 'server_error':
    case 'session_error':
      return 'Sign-in is temporarily unavailable. Please try again.';
    case 'profile-update-failed':
      return 'Could not save your profile changes. Please try again.';
    case 'Network error — check your connection':
      return error;
    default:
      // Never echo the raw value: unknown codes arrive from the `auth_error` URL
      // param and are rendered in a role=alert inside our own sign-in dialog, so
      // passing them through let any link publish attacker-written copy under
      // our branding.
      return 'Something went wrong. Please try again.';
  }
}
