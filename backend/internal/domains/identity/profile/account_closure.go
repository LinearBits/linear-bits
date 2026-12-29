package profile

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/pgtext"
)

// Account closure and data export — the two customer-serving functions that
// only existed for admins.
//
// GDPR erasure has been available since the admin console shipped, as
// POST /api/admin/users/{id}/anonymize. A customer could not invoke it. There
// was no export at all. So the right to erasure required emailing support and
// hoping, and the right to portability did not exist. Both are legal
// obligations in the EU, the UK and California, and both are the kind of thing
// people only discover is missing at the exact moment they are already unhappy.
//
// Two things the admin path gets wrong that this one must not:
//
//  1. It does not cancel Stripe. Anonymising a Pro subscriber leaves the
//     subscription live, so an erased account keeps being charged — which is a
//     chargeback with extra steps, and a complaint nobody can answer because
//     the account it refers to no longer has an email. Closure cancels billing
//     FIRST and aborts if that fails.
//  2. It does not invalidate sessions. `password_hash = null` does not log
//     anyone out. Closure revokes sessions in the erasure transaction.

// AccountCloser is the persistence surface for closure and export. Kept off the
// Store interface so the profile handler's existing tests are unaffected.
type AccountCloser interface {
	// AnonymizeProfile scrubs PII and revokes sessions in one transaction,
	// keeping aggregate rows so shared artefacts do not develop holes.
	AnonymizeProfile(ctx context.Context, profileID string) (bool, error)
	// EraseJobsAccount clears any separate archived Jobs account before erasure here.
	EraseJobsAccount(ctx context.Context, profileID, verifiedEmail string) error
	// ExportProfileData collects everything this person may take with them.
	ExportProfileData(ctx context.Context, profileID string) (map[string]any, error)
	// RecordClosureAudit writes the erasure to the same trail as the admin path.
	// It never takes the erased address, IP or user agent: see
	// Repository.RecordClosureAudit.
	RecordClosureAudit(ctx context.Context, profileID, summary string) error
}

// authCacheInvalidator and sessionDestroyer are optionally implemented by
// Authenticator (auth.Handler). Revoking the session epoch is not enough on its
// own: ProfileFromRequest answers from a 30s process cache, so without the
// invalidation a just-closed account keeps passing authentication for the rest
// of that window. The admin anonymize path already invalidates; closure did
// not.
type authCacheInvalidator interface {
	InvalidateAuthCache(pid string)
}

type sessionDestroyer interface {
	DestroyCurrentSession(ctx context.Context) error
}

// signInRecencyReader is optionally implemented by Authenticator (auth.Handler):
// when the current session was issued by a sign-in. Closure asks every account
// to have signed in within closureReauthWindow: the password, OAuth round trip,
// phone code or wallet signature it just gave is the proof that the owner is
// present.
type signInRecencyReader interface {
	SessionSignedInAt(ctx context.Context) (time.Time, bool)
}

type erasureReadiness interface {
	ErasureReady(ctx context.Context) error
}

const (
	// CloseAccountPhrase is what an account without an email types to confirm.
	CloseAccountPhrase    = "close my account"
	closureReauthWindow   = 10 * time.Minute
	maxProfileExportBytes = 64 << 20
)

// BillingCanceller ends a subscription as part of closure. Implemented by the
// billing handler; injected to avoid a profile → billing dependency.
type BillingCanceller interface {
	// CancelForAccountClosure cancels immediately and reports whether anything
	// was cancelled. It must be a no-op (nil error) for a profile with no
	// subscription, so a free account can always close.
	CancelForAccountClosure(ctx context.Context, profileID string) (canceled bool, err error)
}

// WithAccountCloser wires closure persistence. A nil closer makes the
// endpoints answer 503 rather than half-deleting anything.
func WithAccountCloser(c AccountCloser) HandlerOption {
	return func(h *Handler) { h.closer = c }
}

// WithBillingCanceller wires subscription cancellation into closure.
func WithBillingCanceller(b BillingCanceller) HandlerOption {
	return func(h *Handler) { h.billingCancel = b }
}

func (h *Handler) registerAccountClosureRoutes(mux httproute.Router) {
	user := httproute.With(mux, httproute.Free(), httproute.Access(httproute.User))
	user.HandleFunc("GET /api/profiles/me/export", h.handleExportMyData)
	user.HandleFunc("POST /api/profiles/me/delete", h.handleCloseMyAccount)
}

// signedInProfile resolves a real (non-guest) account, writing the error
// response and returning nil otherwise.
func (h *Handler) signedInProfile(w http.ResponseWriter, r *http.Request) *identitykit.Profile {
	p, code, msg := h.auth.ProfileFromRequest(r.Context(), r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return nil
	}
	if p == nil || p.IsAnonymous {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return nil
	}
	return p
}

// handleExportMyData returns everything the account holds about this person, as
// one JSON document they can keep.
func (h *Handler) handleExportMyData(w http.ResponseWriter, r *http.Request) {
	p := h.signedInProfile(w, r)
	if p == nil {
		return
	}
	if h.closer == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "export is unavailable")
		return
	}
	data, err := h.closer.ExportProfileData(r.Context(), p.ID)
	if errors.Is(err, errJobsExportUnavailable) {
		// Already logged where it happened. Not a fault in this service, and
		// retrying is the right response, so say so instead of answering 500.
		w.Header().Set("Retry-After", "60")
		httputil.WriteErr(w, http.StatusServiceUnavailable,
			"part of your export is temporarily unavailable; try again in a few minutes")
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not build your export")
		return
	}
	if h.erpExport != nil && p.EmailVerifiedAt != nil && strings.TrimSpace(p.Email) != "" {
		workspaces, err := h.erpExport(r.Context(), p.ID, strings.TrimSpace(p.Email))
		if err != nil {
			// The Jobs rule above: an export missing a section must not look complete.
			slog.WarnContext(r.Context(), "profile export: ERP workspaces unavailable", "profile", p.ID, "error", err)
			w.Header().Set("Retry-After", "60")
			httputil.WriteErr(w, http.StatusServiceUnavailable,
				"part of your export is temporarily unavailable; try again in a few minutes")
			return
		}
		if len(workspaces) > 0 {
			data["erp_workspaces"] = workspaces
		}
	}
	data["profile_id"] = p.ID
	data["exported_at"] = time.Now().UTC()
	var buf boundedBuffer
	buf.limit = maxProfileExportBytes
	if err := json.NewEncoder(&buf).Encode(data); err != nil {
		if errors.Is(err, errExportTooLarge) {
			httputil.WriteErr(w, http.StatusRequestEntityTooLarge, "export exceeds maximum download size; contact support for an archive")
			return
		}
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not encode your export")
		return
	}
	payload := buf.buf.Bytes()
	// An export is per-identity and must never be cached by a shared proxy or
	// left in the browser cache of a shared machine.
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Content-Disposition", `attachment; filename="linear-learn-export.json"`)
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(payload)
}

var errExportTooLarge = errors.New("export exceeds maximum download size")

type boundedBuffer struct {
	buf   bytes.Buffer
	limit int
}

func (b *boundedBuffer) Write(p []byte) (int, error) {
	if b.buf.Len()+len(p) > b.limit {
		return 0, errExportTooLarge
	}
	return b.buf.Write(p)
}

type closeAccountRequest struct {
	// Confirm must be the account's own email address, typed out. A destructive
	// irreversible action needs a deliberate act, not a click that a mis-tap or
	// a CSRF-shaped accident could produce. An account with no email types
	// CloseAccountPhrase. Either way the session must come from a recent sign-in.
	Confirm string `json:"confirm"`
	// Reason is optional and kept only in the audit trail.
	Reason string `json:"reason"`
}

// handleCloseMyAccount performs self-serve erasure.
//
// Order matters and is not negotiable: cancel billing, then scrub, then kill
// sessions. Scrubbing first would leave a live subscription attached to a
// profile with no email to bill notices to, and killing sessions first would
// log the person out mid-request before the work was done.
func (h *Handler) handleCloseMyAccount(w http.ResponseWriter, r *http.Request) {
	p := h.signedInProfile(w, r)
	if p == nil {
		return
	}
	if role := p.ResolvedAdminRole(); role != "" {
		message := "admin accounts are closed by another admin, not self-serve"
		if role == identitykit.RoleOwner || role == identitykit.RoleAdmin {
			message = "a full admin must be demoted by another admin before closing this account"
		}
		httputil.WriteErr(w, http.StatusConflict, message)
		return
	}
	if h.closer == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "account closure is unavailable")
		return
	}

	var body closeAccountRequest
	if r.Body != nil {
		dec := json.NewDecoder(io.LimitReader(r.Body, 1<<16))
		if err := dec.Decode(&body); err != nil && !errors.Is(err, io.EOF) {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
			return
		}
	}
	email := strings.TrimSpace(p.Email)
	if email == "" {
		// Phone and wallet accounts have no address to confirm against. They
		// type the phrase, so a blank match can never erase anything.
		if !strings.EqualFold(strings.Join(strings.Fields(body.Confirm), " "), CloseAccountPhrase) {
			httputil.WriteErr(w, http.StatusBadRequest,
				"type "+CloseAccountPhrase+" to confirm")
			return
		}
	} else if !strings.EqualFold(strings.TrimSpace(body.Confirm), email) {
		httputil.WriteErr(w, http.StatusBadRequest,
			"type your account email exactly to confirm")
		return
	}
	// Typing the email back proves nothing: /api/auth/me shows it to whoever
	// holds the session. Every account must come from a sign-in made in the
	// last few minutes, so a session left open on someone else's screen is not
	// enough.
	if !h.signedInRecently(r.Context(), time.Now()) {
		httputil.WriteErr(w, http.StatusForbidden,
			"sign in again to confirm it is you, then close the account within 10 minutes")
		return
	}

	// Verify cross-tenant erasure capability before executing irreversible
	// external side effects (Stripe cancel, Jobs erasure, ERP detach, OAuth revoke).
	if readiness, ok := h.closer.(erasureReadiness); ok {
		if err := readiness.ErasureReady(r.Context()); err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable,
				"account erasure is temporarily unavailable, so nothing was deleted — please try again")
			return
		}
	}

	// An ERP workspace whose only admin leaves would have nobody to run it
	// for the people still working there: another admin first.
	if h.erpAdminCheck != nil {
		verifiedEmail := email
		if p.EmailVerifiedAt == nil {
			verifiedEmail = ""
		}
		names, err := h.erpAdminCheck(r.Context(), p.ID, verifiedEmail)
		if err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable,
				"could not check your ERP workspaces, so nothing was deleted — please try again")
			return
		}
		if len(names) > 0 {
			httputil.WriteErr(w, http.StatusConflict,
				"you are the only admin of the ERP workspace "+strings.Join(names, ", ")+
					"; make another member a workspace admin, then close your account")
			return
		}
	}

	// Billing first. If Stripe cannot be reached we stop: an account that is
	// erased but still billed is strictly worse than one that is still here.
	if h.billingCancel == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable,
			"billing is unavailable, so nothing was deleted — please try again")
		return
	}
	billingCanceled, err := h.billingCancel.CancelForAccountClosure(r.Context(), p.ID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusBadGateway,
			"could not cancel your subscription, so nothing was deleted — please try again")
		return
	}

	// The subscription has ended: finish the erasure even if the client goes
	// away now, or the account would stay open with its billing gone.
	ctx, cancel := context.WithTimeout(context.WithoutCancel(r.Context()), closureEraseBudget)
	defer cancel()

	if err := h.closer.EraseJobsAccount(ctx, p.ID, JobsLinkEmail(email, p.EmailVerifiedAt != nil)); err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusBadGateway,
			"could not erase Jobs data; your account is still open, and your subscription may have ended — please try again")
		return
	}

	// ERP accounts are matched by this email, so they are shut before the
	// erasure clears it.
	if err := DetachERPAccounts(ctx, h.erpDetach, p.ID, email, p.EmailVerifiedAt != nil); err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusBadGateway,
			"could not close your ERP workspace accounts; your account is still open, and your subscription may have ended — please try again")
		return
	}

	h.revokeStorageGrants(ctx, p.ID)

	found, err := h.closer.AnonymizeProfile(ctx, p.ID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError,
			"could not finish closing your account; billing or Jobs data may have changed — please try again")
		return
	}
	if !found {
		httputil.WriteErr(w, http.StatusNotFound, "account not found")
		return
	}

	// Best-effort from here: the erasure has already happened, and reporting a
	// failure now would invite a retry that can no longer confirm the email.
	if inv, ok := h.auth.(authCacheInvalidator); ok {
		inv.InvalidateAuthCache(p.ID)
	}
	if sd, ok := h.auth.(sessionDestroyer); ok {
		if err := sd.DestroyCurrentSession(ctx); err != nil {
			slog.ErrorContext(r.Context(), "profile: closed account kept its own session",
				"profile", p.ID, "error", err)
		}
	}
	summary := "Self-serve account closure (GDPR erasure)"
	if reason := clip(body.Reason, 500); reason != "" {
		summary += " — " + reason
	}
	if err := h.closer.RecordClosureAudit(ctx, p.ID, summary); err != nil {
		slog.WarnContext(r.Context(), "profile: closure audit write failed", "profile", p.ID, "error", err)
	}

	httputil.WriteJSON(w, http.StatusOK, accountClosureResponse{
		OK:                 true,
		SubscriptionEnded:  billingCanceled,
		SessionsTerminated: true,
	})
}

type accountClosureResponse struct {
	OK                 bool `json:"ok"`
	SubscriptionEnded  bool `json:"subscription_ended"`
	SessionsTerminated bool `json:"sessions_terminated"`
}

// signedInRecently reports whether the request's session was issued by a
// sign-in within closureReauthWindow. Without the session reader (an
// authenticator that cannot say) it answers no.
func (h *Handler) signedInRecently(ctx context.Context, now time.Time) bool {
	reader, ok := h.auth.(signInRecencyReader)
	if !ok {
		return false
	}
	at, ok := reader.SessionSignedInAt(ctx)
	if !ok {
		return false
	}
	age := now.Sub(at)
	// A minute of clock skew between replicas, never a sign-in from the future.
	return age >= -time.Minute && age <= closureReauthWindow
}

// StorageGrantRevoker is the slice of the repository an erasure uses to
// withdraw third-party storage grants. *Repository satisfies it.
type StorageGrantRevoker interface {
	ListStorageIntegrations(ctx context.Context, profileID string) ([]StorageIntegrationStatus, error)
	DeleteStorageIntegrationSecure(ctx context.Context, profileID, provider string) error
}

// closureEraseBudget bounds what closure does after billing is cancelled: the
// 20 s Jobs erase, the storage revocations and the erasure transaction.
const closureEraseBudget = 60 * time.Second

// closureStorageRevokeBudget bounds the provider calls closure makes, inside
// the account-data route budget it shares with Stripe and the Jobs erase.
const closureStorageRevokeBudget = 15 * time.Second

func (h *Handler) revokeStorageGrants(ctx context.Context, profileID string) {
	if revoker, ok := h.repo.(StorageGrantRevoker); ok {
		RevokeStorageGrants(ctx, revoker, profileID)
	}
}

// RevokeStorageGrants revokes every connected Drive/Dropbox/OneDrive grant
// before erasure deletes the rows that hold them. Erasure used to drop the
// encrypted refresh token without telling the provider, leaving a live grant
// on the person's storage account that any backup of the row could still use —
// the orphan DeleteStorageIntegrationSecure exists to prevent. Best effort: a
// provider outage must not keep someone from being forgotten, so failures are
// logged and the erasure still deletes the row. Shared by self-service closure
// and the admin anonymize path.
func RevokeStorageGrants(ctx context.Context, revoker StorageGrantRevoker, profileID string) {
	if revoker == nil {
		return
	}
	ctx, cancel := context.WithTimeout(ctx, closureStorageRevokeBudget)
	defer cancel()
	integrations, err := revoker.ListStorageIntegrations(ctx, profileID)
	if err != nil {
		slog.WarnContext(ctx, "profile: closure could not list storage grants", "profile", profileID, "error", err)
		return
	}
	for _, integration := range integrations {
		if integration.AuthKind != "oauth" {
			continue
		}
		if err := revoker.DeleteStorageIntegrationSecure(ctx, profileID, integration.Provider); err != nil {
			slog.WarnContext(ctx, "profile: closure could not revoke a storage grant",
				"profile", profileID, "provider", integration.Provider, "error", err)
		}
	}
}

func clip(s string, n int) string {
	// A NUL is refused by a text column too, which lost the audit row.
	s = strings.TrimSpace(pgtext.Text(s))
	if len(s) <= n {
		return s
	}
	// Cut on a rune boundary: half a multi-byte character is invalid UTF-8,
	// which Postgres rejects, losing the audit row.
	for n > 0 && !utf8.RuneStart(s[n]) {
		n--
	}
	return s[:n]
}
