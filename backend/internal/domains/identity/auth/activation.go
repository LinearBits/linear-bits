package auth

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/mail"
)

const (
	activationTTL          = 48 * time.Hour
	activationExpiresLabel = "48 hours"
)

func (s *Handler) registerActivationRoutes(mux httproute.Router) {
	delegated := httproute.With(mux, httproute.Access(httproute.Delegated))
	delegated.HandleFunc("POST /api/auth/activate", s.handleActivateAccount)
	// Delegated, not Guest: the Guest guard runs ProfileFromRequest, which
	// refuses an unactivated account with 403 "account not activated", the
	// very caller who needs a resend. The handler reads the session itself.
	delegated.HandleFunc("POST /api/auth/resend-activation", s.handleResendActivation)
}

// activationRedeemsPerHour is the per-address budget for redeeming links. It
// matches sign-up's own: everyone a class or an office registers from one
// address in an hour has to be able to click their link from it too. The token
// is 256 random bits, so this bounds load, not guessing.
const activationRedeemsPerHour = passwordSignupsPerHour

// ensureActivationLimiters returns the per-address redeem budget and the
// per-account resend budget. They were one 5-an-hour limiter, so with the
// activation gate on, the sixth person behind a shared address to click a
// valid link in an hour got a 429 and stayed locked out of the product.
func (s *Handler) ensureActivationLimiters() (redeem, resend *keyedLimiter) {
	// Built on first use from concurrent request handlers: unguarded, two first
	// requests each made a limiter and one budget was thrown away.
	s.activationLimitOnce.Do(func() {
		s.limiterMu.Lock()
		defer s.limiterMu.Unlock()
		if s.activationLimit == nil {
			s.activationLimit = newKeyedLimiter(5, time.Hour)
		}
		if s.activationRedeemLimit == nil {
			s.activationRedeemLimit = newKeyedLimiter(PerReplicaLimit(activationRedeemsPerHour), time.Hour)
		}
	})
	return s.activationRedeemLimit, s.activationLimit
}

// issueActivation mints a one-time activation token and emails it.
//
// Best-effort by design: a new account exists whether or not the mail lands,
// and failing the sign-up because SMTP hiccuped would be a worse outcome than
// an unverified account the owner can prompt to resend. Every failure is logged;
// the error is returned for the explicit resend, which must not report "sent".
func (s *Handler) issueActivation(ctx context.Context, p *identitykit.Profile) error {
	if s == nil || p == nil || p.IsAnonymous || strings.TrimSpace(p.Email) == "" {
		return nil
	}
	if s.sqlDB == nil {
		slog.WarnContext(ctx, "auth: activation skipped — no database handle", "profile", p.ID)
		return errActivationUnavailable
	}
	if s.mail == nil || !s.mail.Available() {
		slog.WarnContext(ctx, "auth: activation skipped — mail not configured", "profile", p.ID)
		return errActivationUnavailable
	}
	base := strings.TrimRight(s.mail.AppBaseURL(), "/")
	if base == "" {
		// The link is the entire message. Sending mail whose only button goes
		// nowhere trains people to ignore activation mail.
		slog.WarnContext(ctx, "auth: activation skipped — APP_URL unset", "profile", p.ID)
		return errActivationUnavailable
	}
	raw, err := randomURLToken(32)
	if err != nil {
		slog.ErrorContext(ctx, "auth: activation token generation failed", "error", err, "profile", p.ID)
		return err
	}
	email := strings.ToLower(strings.TrimSpace(p.Email))
	// Supersede any earlier unused token: two live links for one address is a
	// larger window than the feature needs.
	// One transaction: superseding the old link and minting the new one must
	// land together, or a failed insert leaves the user with no live link.
	tx, err := s.sqlDB.BeginTx(ctx, nil)
	if err != nil {
		slog.ErrorContext(ctx, "auth: activation token tx begin failed", "error", err, "profile", p.ID)
		return err
	}
	defer tx.Rollback() //nolint:errcheck
	if _, err := tx.ExecContext(ctx,
		`update identity.email_activation_tokens set used_at = now()
		 where profile_id = $1::uuid and used_at is null`, p.ID); err != nil {
		slog.ErrorContext(ctx, "auth: could not supersede activation tokens", "error", err, "profile", p.ID)
		return err
	}
	if _, err := tx.ExecContext(ctx, `
insert into identity.email_activation_tokens (profile_id, email, token_hash, expires_at)
values ($1::uuid, $2, $3, $4)`,
		p.ID, email, hashPasswordResetToken(raw), time.Now().Add(activationTTL),
	); err != nil {
		slog.ErrorContext(ctx, "auth: activation token insert failed", "error", err, "profile", p.ID)
		return err
	}
	if err := tx.Commit(); err != nil {
		slog.ErrorContext(ctx, "auth: activation token commit failed", "error", err, "profile", p.ID)
		return err
	}
	url := base + "/activate?token=" + raw
	if err := s.mail.SendAccountActivation(ctx, email, mail.AccountActivationData{
		ActivateURL: url,
		UserName:    strings.TrimSpace(p.DisplayName),
		ExpiresIn:   activationExpiresLabel,
	}); err != nil {
		// The token is invalidated so a dead link is never left live — the same
		// rule the password-reset path follows. Detach from the request context so
		// client disconnects or timeouts still clean up the unmailed token.
		cleanCtx, cleanCancel := context.WithTimeout(context.WithoutCancel(ctx), 3*time.Second)
		_, derr := s.sqlDB.ExecContext(cleanCtx,
			`update identity.email_activation_tokens set used_at = now()
			 where profile_id = $1::uuid and used_at is null`, p.ID)
		cleanCancel()
		if derr != nil {
			slog.ErrorContext(ctx, "auth: could not invalidate unsent activation token", "error", derr, "profile", p.ID)
		}
		slog.ErrorContext(ctx, "auth: activation email failed", "error", err, "profile", p.ID)
		return err
	}
	return nil
}

var errActivationUnavailable = errors.New("activation email unavailable")

func (s *Handler) handleActivateAccount(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Token string `json:"token"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	token := strings.TrimSpace(body.Token)
	if token == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "token required")
		return
	}
	if redeem, _ := s.ensureActivationLimiters(); !redeem.allow(clientIP(r)) {
		httputil.WriteErr(w, http.StatusTooManyRequests, "rate limit exceeded")
		return
	}
	if s.sqlDB == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}

	tx, err := s.sqlDB.BeginTx(r.Context(), nil)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "activation failed")
		return
	}
	defer tx.Rollback() //nolint:errcheck
	// The token and matching profile must change together. The token row lock
	// also prevents two concurrent requests from redeeming the same link.
	var profileID, email string
	err = tx.QueryRowContext(r.Context(), `
update identity.email_activation_tokens
set used_at = now()
where token_hash = $1 and used_at is null and expires_at > now()
returning profile_id::text, email`,
		hashPasswordResetToken(token),
	).Scan(&profileID, &email)
	if errors.Is(err, sql.ErrNoRows) {
		// Used, expired, or never existed — all the same to the caller, and the
		// copy says what to do next rather than which of the three it was.
		httputil.WriteErr(w, http.StatusBadRequest,
			"This activation link is no longer valid. Request a new one and we will email it.")
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "activation failed")
		return
	}
	port := s.requireProfileAuth()
	if port == nil {
		httputil.LogAndWriteErrForRequest(w, r, errProfileAuthPortUnavailable, http.StatusInternalServerError, "activation failed")
		return
	}
	updated, err := port.MarkEmailVerifiedSQLTx(r.Context(), tx, profileID, email)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "activation failed")
		return
	}
	if updated != 1 {
		httputil.WriteErr(w, http.StatusBadRequest,
			"This activation link is no longer valid. Request a new one and we will email it.")
		return
	}
	if err := tx.Commit(); err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "activation failed")
		return
	}
	s.InvalidateAuthCache(profileID)
	httputil.WriteJSON(w, http.StatusOK, activationConfirmedResponse{OK: true, Email: email})
}

func (s *Handler) handleResendActivation(w http.ResponseWriter, r *http.Request) {
	pid := s.profileIDFromContext(r.Context())
	if pid == "" {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return
	}
	if s.refuseIfImpersonating(w, r) {
		return
	}
	// profileAndEpoch, not ProfileByID: only it hydrates email_verified_at, and
	// the session must still be one ProfileFromRequest would honor.
	p, epoch, err := s.profileAndEpoch(r.Context(), pid)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "database error")
		return
	}
	if p == nil || sessionRevokedWithEpoch(r.Context(), s, epoch) {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return
	}
	if p.IsSuspended() {
		httputil.WriteErr(w, http.StatusForbidden, "account suspended")
		return
	}
	if _, resend := s.ensureActivationLimiters(); !resend.allow(pid) {
		httputil.WriteErr(w, http.StatusTooManyRequests,
			"Too many activation emails requested. Try again later.")
		return
	}
	if p.IsAnonymous || strings.TrimSpace(p.Email) == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "no email address on this account")
		return
	}
	if p.EmailVerifiedAt != nil {
		// Not an error: re-clicking "resend" after activating in another tab
		// should read as done, not as a failure.
		httputil.WriteJSON(w, http.StatusOK, activationResendResponse{OK: true, AlreadyVerified: true})
		return
	}
	// Sign-up may skip the mail silently; an explicit resend must not report
	// "sent" when nothing can be sent.
	if s.sqlDB == nil || s.mail == nil || !s.mail.Available() || strings.TrimSpace(s.mail.AppBaseURL()) == "" {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "activation email is temporarily unavailable")
		return
	}
	if err := s.issueActivation(r.Context(), p); err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "activation email is temporarily unavailable")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, activationResendResponse{OK: true})
}

type activationConfirmedResponse struct {
	OK    bool   `json:"ok"`
	Email string `json:"email"`
}

type activationResendResponse struct {
	OK              bool `json:"ok"`
	AlreadyVerified bool `json:"already_verified,omitempty"`
}

// activationRequired reports whether unverified accounts are blocked, from the
// `accountActivation` site-config row.
//
// Memoized for a minute: this is consulted on every authenticated request, and
// the flag changes about once a year. A config lookup error must not flip a
// previously enabled gate off (that would let unverified accounts through
// while activation is supposed to be on). With no prior successful read, a
// lookup error fails closed so the gate cannot be disabled by a DB blip.
func (s *Handler) activationRequired(ctx context.Context) bool {
	if s == nil || s.sqlDB == nil {
		return false
	}
	s.activationGateMu.Lock()
	fresh := time.Now().Before(s.activationGateAt)
	cached := s.activationGateOn
	s.activationGateMu.Unlock()
	if fresh {
		return cached
	}
	var raw []byte
	required := false
	if err := s.sqlDB.QueryRowContext(ctx,
		`select value from platform.site_config where key = 'accountActivation'`,
	).Scan(&raw); err == nil {
		var cfg struct {
			Required bool `json:"required"`
		}
		if json.Unmarshal(raw, &cfg) == nil {
			required = cfg.Required
		}
	} else if errors.Is(err, sql.ErrNoRows) {
		required = false
	} else {
		// A caller that hung up is not evidence about the database; failing
		// closed for this request is enough, and caching it would block every
		// unverified user for the next minute on one cancelled request.
		if ctx.Err() != nil {
			s.activationGateMu.Lock()
			defer s.activationGateMu.Unlock()
			if s.activationGateKnown {
				return s.activationGateOn
			}
			return true
		}
		slog.ErrorContext(ctx, "auth: activation gate lookup failed", "error", err)
		s.activationGateMu.Lock()
		if s.activationGateKnown {
			required = s.activationGateOn
		} else {
			required = true
			s.activationGateOn = true
		}
		s.activationGateAt = time.Now().Add(time.Minute)
		s.activationGateMu.Unlock()
		return required
	}
	s.activationGateMu.Lock()
	s.activationGateOn = required
	s.activationGateKnown = true
	s.activationGateAt = time.Now().Add(time.Minute)
	s.activationGateMu.Unlock()
	return required
}

// ActivationBlocked reports whether this request must be refused because the
// account has not confirmed its email and the deployment requires it.
//
// Deliberately NOT applied to `/api/auth/me`, `/api/auth/activate` or
// `/api/auth/resend-activation`: those read the session directly rather than
// through ProfileFromRequest, which is what leaves an unverified user able to
// see who they are and ask for a new link instead of a dead end.
func (s *Handler) ActivationBlocked(ctx context.Context, p *identitykit.Profile) bool {
	if p == nil || p.IsAnonymous || EmailVerified(p) {
		return false
	}
	// A deployment whose mail service is wired but has no working sender cannot
	// deliver an activation link, so the gate would lock every new account out
	// with no way to satisfy it. An unwired service is not that case and stays
	// closed like any other unknown.
	if s != nil && s.mail != nil && !s.mail.Available() {
		return false
	}
	return s.activationRequired(ctx)
}
