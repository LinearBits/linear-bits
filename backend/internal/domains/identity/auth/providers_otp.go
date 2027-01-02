package auth

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/erpcontract"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

const (
	otpChallengeTTL          = 10 * time.Minute
	maxOTPAttempts           = 5
	otpBindingKey            = "auth_otp_binding"
	defaultOTPStartHourlyMax = 40
	maxOTPRequestBodyBytes   = 4096
)

var (
	otpStartByIP  = newKeyedLimiter(PerReplicaLimit(10), time.Hour)
	otpVerifyByIP = newKeyedLimiter(PerReplicaLimit(30), time.Hour)
	// otpStartGlobal bounds paid Twilio Verify sends from every caller at once.
	// The per-IP, per-phone and per-session limits all fall to an attacker who
	// rotates addresses and premium-rate numbers (SMS pumping); this ceiling
	// caps the bill instead. It counts only sends that passed those limits, so
	// resend taps and refused requests cannot exhaust it for everyone else.
	// OTP_START_HOURLY_MAX overrides the default.
	otpStartGlobal = newRollingHourCap(PerReplicaLimit(otpStartHourlyMax()))
)

func otpStartHourlyMax() int {
	if n := config.OTPStartHourlyMax(); n > 0 {
		return n
	}
	return defaultOTPStartHourlyMax
}

type otpStartResponse struct {
	ChallengeID string    `json:"challenge_id"`
	Channel     string    `json:"channel"`
	ExpiresAt   time.Time `json:"expires_at"`
	ExpiresIn   int       `json:"expires_in"`
}

func (s *Handler) handleOTPStart(w http.ResponseWriter, r *http.Request) {
	if !s.phoneEnabled() {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "phone sign-in unavailable")
		return
	}
	if s.IsImpersonating(r.Context()) {
		httputil.WriteErr(w, http.StatusForbidden, "sign-in unavailable while impersonating")
		return
	}
	var body struct {
		Phone   string `json:"phone"`
		Channel string `json:"channel"`
	}
	r.Body = http.MaxBytesReader(w, r.Body, maxOTPRequestBodyBytes)
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	phone, ok := normalizePhoneE164(body.Phone)
	channel := strings.ToLower(strings.TrimSpace(body.Channel))
	if !ok {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid phone number")
		return
	}
	if channel != "sms" && (channel != "whatsapp" || !config.Enabled("TWILIO_VERIFY_WHATSAPP_ENABLED")) {
		httputil.WriteErr(w, http.StatusBadRequest, "unsupported verification channel")
		return
	}
	if !otpStartByIP.allow(clientIP(r)) {
		httputil.WriteErr(w, http.StatusTooManyRequests, "verification temporarily unavailable")
		return
	}
	binding := s.sessionString(r.Context(), otpBindingKey)
	if binding == "" {
		var err error
		binding, err = randomURLToken(32)
		if err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "verification unavailable")
			return
		}
		s.sessions.Put(r.Context(), otpBindingKey, binding)
	}
	profileID := s.currentAuthenticatedProfileID(r)
	store, _ := s.authProviderStore()
	challenge, err := store.ReserveOTPChallenge(
		r.Context(), profileID, phone, channel, hashAuthToken(binding), time.Now().UTC().Add(otpChallengeTTL),
	)
	if errors.Is(err, ErrOTPStartRateLimited) {
		httputil.WriteErr(w, http.StatusTooManyRequests, "verification temporarily unavailable")
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "verification unavailable")
		return
	}
	if admitted, firstRefusal := otpStartGlobal.take(); !admitted {
		cancelOTPChallenge(context.WithoutCancel(r.Context()), store, challenge.ID, "rate_limited")
		if firstRefusal {
			slog.WarnContext(r.Context(), "auth: phone verification hourly cap reached; refusing new sends", "cap", otpStartGlobal.max)
		}
		httputil.WriteErr(w, http.StatusTooManyRequests, "verification temporarily unavailable")
		return
	}
	// Detached from the client: a dropped connection after the SMS went out must
	// not erase the pending row the per-phone limits count, or refund the cap.
	sendCtx := context.WithoutCancel(r.Context())
	providerID, err := s.otp.Start(sendCtx, phone, channel)
	if err != nil {
		// Only a definite provider rejection frees the reservation. On a timeout
		// the SMS may have been sent; the pending row can never be verified.
		if !errors.Is(err, context.DeadlineExceeded) && !isNetTimeout(err) {
			otpStartGlobal.refund()
			cancelOTPChallenge(sendCtx, store, challenge.ID, "provider_rejected")
		}
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "verification unavailable", "channel", channel)
		return
	}
	if err := store.ActivateOTPChallenge(sendCtx, challenge.ID, providerID); err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "verification unavailable")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusAccepted, otpStartResponse{
		ChallengeID: challenge.ID,
		Channel:     channel,
		ExpiresAt:   challenge.ExpiresAt,
		ExpiresIn:   int(otpChallengeTTL.Seconds()),
	})
}

func cancelOTPChallenge(ctx context.Context, store providerStore, challengeID, reason string) {
	if err := store.CancelOTPChallenge(ctx, challengeID); err != nil {
		slog.WarnContext(ctx, "auth: failed to cancel OTP challenge", "challenge_id", challengeID, "reason", reason, "error", err)
	}
}

func (s *Handler) handleOTPVerify(w http.ResponseWriter, r *http.Request) {
	if !s.phoneEnabled() {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "phone sign-in unavailable")
		return
	}
	if s.IsImpersonating(r.Context()) {
		httputil.WriteErr(w, http.StatusForbidden, "sign-in unavailable while impersonating")
		return
	}
	var body struct {
		ChallengeID string `json:"challenge_id"`
		Code        string `json:"code"`
	}
	r.Body = http.MaxBytesReader(w, r.Body, maxOTPRequestBodyBytes)
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	body.ChallengeID = strings.TrimSpace(body.ChallengeID)
	body.Code = strings.TrimSpace(body.Code)
	if body.ChallengeID == "" || !validOTPCode(body.Code) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid verification")
		return
	}
	if !otpVerifyByIP.allow(clientIP(r)) {
		httputil.WriteErr(w, http.StatusTooManyRequests, "verification temporarily unavailable")
		return
	}
	binding := s.sessionString(r.Context(), otpBindingKey)
	if binding == "" {
		httputil.WriteErr(w, http.StatusUnauthorized, "invalid or expired verification")
		return
	}
	currentProfileID := s.currentAuthenticatedProfileID(r)
	store, _ := s.authProviderStore()
	challenge, err := store.BeginOTPVerification(
		r.Context(), body.ChallengeID, currentProfileID, hashAuthToken(binding), maxOTPAttempts,
	)
	if err != nil && !errors.Is(err, ErrOTPChallengeUnavailable) {
		// A failed read says nothing about the code, so it must not tell the
		// person their code expired and cost them a second message.
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "verification unavailable")
		return
	}
	if err != nil || challenge == nil {
		httputil.WriteErr(w, http.StatusUnauthorized, "invalid or expired verification")
		return
	}
	approved, err := s.otp.Check(r.Context(), challenge.ProviderChallengeID, body.Code)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "verification unavailable")
		return
	}
	if !approved {
		httputil.WriteErr(w, http.StatusUnauthorized, "invalid or expired verification")
		return
	}
	p, created, err := store.CompleteOTPAuthentication(s.signupContext(r), body.ChallengeID, currentProfileID)
	if errors.Is(err, identitykit.ErrSignupsPaused) {
		writeSignupsPaused(w)
		return
	}
	if errors.Is(err, ErrIdentityConflict) {
		httputil.WriteErr(w, http.StatusConflict, "identity already linked")
		return
	}
	if errors.Is(err, ErrAccountLinkRequired) {
		httputil.WriteErr(w, http.StatusConflict, "account_link_required")
		return
	}
	if errors.Is(err, ErrOTPChallengeUnavailable) {
		httputil.WriteErr(w, http.StatusUnauthorized, "invalid or expired verification")
		return
	}
	if err != nil || p == nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not complete verification")
		return
	}
	s.announceCreatedAccount(r.Context(), p, created)
	if p.IsSuspended() {
		httputil.WriteErr(w, http.StatusUnauthorized, "could not sign in")
		return
	}
	s.sessions.Remove(r.Context(), otpBindingKey)
	s.provisionApplyInbox(r.Context(), p)
	refreshed, err := s.issueSessionWithProfile(r.Context(), p.ID, erpcontract.SignInPhone, nil)
	if err != nil {
		s.writeSessionsUnavailable(w)
		return
	}
	p = refreshed
	s.welcomeCreatedAccount(r.Context(), p, created)
	httputil.WriteJSON(w, http.StatusOK, identitykit.GuestSession{ProfileID: p.ID, Profile: *p, AccountCreated: created})
}
