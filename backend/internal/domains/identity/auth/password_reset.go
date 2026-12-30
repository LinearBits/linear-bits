package auth

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"golang.org/x/crypto/bcrypt"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/clientip"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/mail"
)

const passwordResetTTL = time.Hour
const passwordResetExpiresLabel = "1 hour"

// passwordResetLimiterSet holds the per-server soft caps for reset traffic.
type passwordResetLimiterSet struct {
	forgotByIP    *keyedLimiter
	forgotByEmail *keyedLimiter
	resetByIP     *keyedLimiter
	resetByToken  *keyedLimiter
}

func newPasswordResetLimiterSet() *passwordResetLimiterSet {
	return &passwordResetLimiterSet{
		forgotByIP:    newKeyedLimiter(PerReplicaLimit(10), time.Hour),
		forgotByEmail: newKeyedLimiter(PerReplicaLimit(5), time.Hour),
		resetByIP:     newKeyedLimiter(PerReplicaLimit(30), time.Hour),
		resetByToken:  newKeyedLimiter(PerReplicaLimit(10), time.Hour),
	}
}

func (s *passwordResetLimiterSet) close() {
	if s == nil {
		return
	}
	s.forgotByIP.close()
	s.forgotByEmail.close()
	s.resetByIP.close()
	s.resetByToken.close()
}

func (s *Handler) ensurePasswordSignupLimiter() *keyedLimiter {
	s.limiterMu.Lock()
	defer s.limiterMu.Unlock()
	if s.passwordSignupLimit == nil {
		s.passwordSignupLimit = newKeyedLimiter(PerReplicaLimit(passwordSignupsPerHour), time.Hour)
	}
	return s.passwordSignupLimit
}

func (s *Handler) ensurePasswordResetLimiters() *passwordResetLimiterSet {
	s.limiterMu.Lock()
	defer s.limiterMu.Unlock()
	if s.passwordResetLimits == nil {
		s.passwordResetLimits = newPasswordResetLimiterSet()
	}
	return s.passwordResetLimits
}

func hashPasswordResetToken(raw string) string {
	sum := sha256.Sum256([]byte(raw))
	return hex.EncodeToString(sum[:])
}

// clientIP keys every per-address limiter in this package; IPv6 by its /64.
func clientIP(r *http.Request) string {
	return clientip.LimitKey(r)
}

func (s *Handler) handleForgotPassword(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		httputil.WriteErr(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 16<<10)
	var body struct {
		Email string `json:"email"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	email := strings.TrimSpace(strings.ToLower(body.Email))
	writeOpaqueOK := func() {
		httputil.WriteJSON(w, http.StatusOK, struct {
			OK      bool   `json:"ok"`
			Message string `json:"message"`
		}{
			OK:      true,
			Message: "If an account exists for that email, we sent a reset link.",
		})
	}
	ip := clientIP(r)
	limits := s.ensurePasswordResetLimiters()
	if !limits.forgotByIP.allow(ip) {
		httputil.WriteErr(w, http.StatusTooManyRequests, "rate limit exceeded")
		return
	}
	if ValidEmail(email) && !limits.forgotByEmail.allow(email) {
		// Still opaque so callers cannot probe which emails are registered.
		writeOpaqueOK()
		return
	}
	if !ValidEmail(email) {
		writeOpaqueOK()
		return
	}
	p, hash, err := s.profiles.ProfileByEmail(r.Context(), email)
	if err != nil {
		// Still opaque to the caller, but a lookup outage must not look like
		// "no such account" in the logs.
		slog.ErrorContext(r.Context(), "auth: forgot-password lookup failed", "error", err)
	}
	if err != nil || p == nil || hash == "" || p.IsSuspended() {
		writeOpaqueOK()
		return
	}
	if s.mail == nil || !s.mail.Available() {
		slog.WarnContext(r.Context(), "auth: password reset skipped — mail not configured", "profile", p.ID)
		writeOpaqueOK()
		return
	}
	base := strings.TrimRight(s.mail.AppBaseURL(), "/")
	if base == "" {
		slog.WarnContext(r.Context(), "auth: password reset skipped — APP_URL not set")
		writeOpaqueOK()
		return
	}

	raw, err := database.NewSessionToken()
	if err != nil {
		slog.ErrorContext(r.Context(), "auth: mint reset token failed", "error", err)
		writeOpaqueOK()
		return
	}
	tokenHash := hashPasswordResetToken(raw)
	ua := r.UserAgent()
	if strings.HasPrefix(strings.ToLower(strings.TrimSpace(ua)), "admin-console") {
		ua = "browser"
	}
	resetToken, err := s.profiles.ReplacePasswordResetToken(
		r.Context(),
		p.ID,
		tokenHash,
		ua,
		time.Now().UTC().Add(passwordResetTTL),
	)
	if err != nil {
		slog.ErrorContext(r.Context(), "auth: store reset token failed", "error", err)
		writeOpaqueOK()
		return
	}

	resetURL := base + "/reset-password?token=" + raw
	name := strings.TrimSpace(p.DisplayName)
	// Sent off the request so the provider round trip does not make a
	// registered address answer measurably slower than an unknown one.
	s.notifyInBackground(r.Context(), "auth.password_reset.send", func(ctx context.Context) {
		s.sendPasswordReset(ctx, p.ID, resetToken.ID, email, mail.PasswordResetData{
			ResetURL:  resetURL,
			UserName:  name,
			ExpiresIn: passwordResetExpiresLabel,
		})
	})
	writeOpaqueOK()
}

func (s *Handler) sendPasswordReset(ctx context.Context, profileID, tokenID, email string, data mail.PasswordResetData) {
	if err := s.mail.SendPasswordReset(ctx, email, data); err != nil {
		slog.ErrorContext(ctx, "auth: send password reset failed", "error", err, "profile", profileID)
		if _, invErr := s.profiles.MarkPasswordResetTokenUsed(ctx, tokenID); invErr != nil {
			slog.ErrorContext(ctx, "auth: invalidate reset token after send failure", "error", invErr, "profile", profileID)
		}
	}
}

func (s *Handler) handleResetPassword(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		httputil.WriteErr(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 16<<10)
	var body struct {
		Token    string `json:"token"`
		Password string `json:"password"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	token := strings.TrimSpace(body.Token)
	password := body.Password
	if token == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid or expired reset link")
		return
	}
	if message := passwordPolicyMessage(password); message != "" {
		httputil.WriteErr(w, http.StatusBadRequest, message)
		return
	}
	ip := clientIP(r)
	limits := s.ensurePasswordResetLimiters()
	if !limits.resetByIP.allow(ip) {
		httputil.WriteErr(w, http.StatusTooManyRequests, "rate limit exceeded")
		return
	}
	tokenHash := hashPasswordResetToken(token)
	if len(tokenHash) >= 16 && !limits.resetByToken.allow(tokenHash[:16]) {
		httputil.WriteErr(w, http.StatusTooManyRequests, "rate limit exceeded")
		return
	}

	tok, err := s.profiles.PasswordResetTokenByHash(r.Context(), tokenHash)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "database error")
		return
	}
	if tok == nil || tok.UsedAt != nil || time.Now().UTC().After(tok.ExpiresAt.UTC()) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid or expired reset link")
		return
	}
	target, err := s.profiles.ProfileByID(r.Context(), tok.ProfileID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "database error")
		return
	}
	if target == nil || target.IsSuspended() {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid or expired reset link")
		return
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcryptCost)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not hash password")
		return
	}
	profileID, err := s.profiles.ConsumePasswordReset(r.Context(), tokenHash, string(hash))
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not update password")
		return
	}
	if profileID == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid or expired reset link")
		return
	}
	// ConsumePasswordReset bumps session_epoch; drop any short-lived auth cache.
	s.InvalidateAuthCache(profileID)
	httputil.WriteJSON(w, http.StatusOK, map[string]bool{"ok": true})
}

func (s *Handler) sendWelcomeEmail(ctx context.Context, email, displayName string) {
	if s.mail == nil || !s.mail.Available() {
		return
	}
	base := strings.TrimRight(s.mail.AppBaseURL(), "/")
	data := welcomeNotificationData(displayName)
	if base != "" {
		data.ActionURL = base + mail.WithCampaign("/learn/memory/rooms", mail.EmailDripCampaign)
		data.ActionText = "Start interview practice"
		data.SecondaryURL = base + mail.WithCampaign("/learn/memory", mail.EmailDripCampaign)
		data.SecondaryText = "Explore Memory Rooms"
		data.Problems = mail.StarterPracticeProblems(base)
	}
	if err := s.mail.SendNotification(ctx, email, data); err != nil {
		slog.WarnContext(ctx, "auth: welcome email failed", "error", err)
	}
}

func welcomeNotificationData(displayName string) mail.NotificationData {
	name := strings.TrimSpace(displayName)
	msg := "Your LinearBits account has been created. Open the app to see the next sign-in or verification step for your account.\n\n" +
		"**Build the skills for your next technical interview:** watch an algorithm move frame by frame, solve a problem in your browser, explain your reasoning, and learn from the test results."
	if name != "" {
		msg = "Hi " + name + ",\n\n" + msg
	}
	return mail.NotificationData{
		Label:     "Welcome",
		Preheader: "Visualize algorithms frame by frame, run code in your browser, and start your first interview drill.",
		Title:     "Welcome to LinearBits",
		Hero:      mail.HeroWelcome,
		Message:   msg,
		Highlights: []string{
			"**Every problem, lesson, and Python solution is free**, and your work saves in your browser as you go.",
			"**Every account can run code on the hosted runner a few times a day**, plus run JavaScript right in the browser with zero setup.",
			"**Pro saves your progress to your account** on every device, raises the hosted run limit, and adds debug traces, AI coaching, and solution reviews.",
		},
		StepsHeading: "Your first 10 minutes on LinearBits",
		Steps: []mail.Step{
			{Title: "Watch a 60-second Visual Replay", Body: "Pick one of the starter problems above and step through how pointers and data move before typing a line."},
			{Title: "Write and test your approach", Body: "Explain your invariant aloud, run edge cases in the browser, and compare time and space complexity."},
			{Title: "Explore Memory Rooms & Interview Canvas", Body: "Turn fragile memorization into spatial intuition and rehearse system design on a live board."},
		},
		CalloutTitle: "Learn, prepare, and take your next career step",
		CalloutBody: "In Learn, replay algorithms visually, write code in your browser, and build a regular practice routine. " +
			"Explore jobs with **Linear Job**, prepare with **Interview Studio** and **Prep Plans**, and improve your applications with **Resume Tooling**. Use **Booking & Calls** to arrange a conversation.",
		Capabilities: mail.DefaultCapabilities,
		Reason:       "You received this because a LinearBits account was just created with this address.",
	}
}
