package identitykit

import "errors"

// SessionCookieName is the canonical HTTP session cookie name shared across
// auth, transport, admin session inspection, and embedded ERP session auth.
const SessionCookieName = "linear_pad_session"

// Sentinel errors returned by admin-initiated password resets. Defined in
// identitykit so admin and auth share one error contract without a
// domain-to-domain import.
var (
	ErrAdminResetNotFound        = errors.New("account not found")
	ErrAdminResetSuspended       = errors.New("account is suspended; reactivate it before sending a reset")
	ErrAdminResetAnonymized      = errors.New("account is anonymized and has no sign-in identity")
	ErrAdminResetNoEmail         = errors.New("account has no email address to send a reset to")
	ErrAdminResetNoPassword      = errors.New("account signs in without a password (Google, GitHub or email code), so there is nothing to reset")
	ErrAdminResetMailUnavailable = errors.New("outbound email is not configured, so no reset was sent")
	ErrAdminResetUnavailable     = errors.New("password reset storage is unavailable, so no reset was sent")
	// ErrAdminResetTooRecent and ErrAdminResetHourlyCap are rate refusals (429).
	ErrAdminResetTooRecent = errors.New("a reset link was sent to this account less than a minute ago")
	ErrAdminResetHourlyCap = errors.New("this account already received the maximum console-sent reset links this hour")
)
