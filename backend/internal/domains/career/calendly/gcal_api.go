package calendly

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"
	"unicode"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	sharedcrypto "github.com/LinearBits/linear-bits/shared/crypto"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"golang.org/x/oauth2"
)

const defaultGoogleCalendarReturn = "/learn#scheduling/availability"

// googleCalendarStatePattern matches randomToken(32): 43 base64url characters.
var googleCalendarStatePattern = regexp.MustCompile(`^[A-Za-z0-9_-]{43}$`)

// googleCalendarView is the owner-facing connection state. available says
// whether this server can connect Google at all.
type googleCalendarView struct {
	Available           bool       `json:"available"`
	Connected           bool       `json:"connected"`
	AccountEmail        string     `json:"accountEmail"`
	Status              string     `json:"status"`
	CheckConflicts      bool       `json:"checkConflicts"`
	ConflictCalendarIDs []string   `json:"conflictCalendarIds"`
	AddBookings         bool       `json:"addBookings"`
	WriteCalendarID     string     `json:"writeCalendarId"`
	LastError           string     `json:"lastError"`
	ConnectedAt         *time.Time `json:"connectedAt"`
}

func googleCalendarViewOf(conn *googleCalendarConnection) googleCalendarView {
	view := googleCalendarView{Available: googleCalendarOAuthConfig() != nil, ConflictCalendarIDs: []string{}}
	if conn == nil {
		return view
	}
	connectedAt := conn.ConnectedAt
	view.Connected = true
	view.AccountEmail = conn.AccountEmail
	view.Status = conn.Status
	view.CheckConflicts = conn.CheckConflicts
	if conn.ConflictCalendarIDs != nil {
		view.ConflictCalendarIDs = conn.ConflictCalendarIDs
	}
	view.AddBookings = conn.AddBookings
	view.WriteCalendarID = conn.WriteCalendarID
	view.LastError = conn.LastError
	view.ConnectedAt = &connectedAt
	return view
}

func (h *Handler) registerGoogleCalendarRoutes(mux httproute.Router) {
	mux.HandleFunc("GET /api/calendly/google-calendar", h.handleGoogleCalendarStatus)
	mux.HandleFunc("PATCH /api/calendly/google-calendar", h.handleGoogleCalendarSettings)
	mux.HandleFunc("DELETE /api/calendly/google-calendar", h.handleGoogleCalendarDisconnect)
	mux.HandleFunc("POST /api/calendly/google-calendar/connect", h.handleGoogleCalendarConnect)
	mux.HandleFunc("GET /api/calendly/google-calendar/callback", h.handleGoogleCalendarCallback)
	mux.HandleFunc("GET /api/calendly/google-calendar/calendars", h.handleGoogleCalendarCalendars)
}

// googleCalendarOwner resolves the signed-in owner and the connector store.
func (h *Handler) googleCalendarOwner(w http.ResponseWriter, r *http.Request) (string, googleCalendarStore, bool) {
	p, code, msg := h.owner(r.Context(), r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return "", nil, false
	}
	store, ok := h.googleCalendarStore()
	if !ok {
		httputil.WriteErr(w, http.StatusNotImplemented, "google calendar unavailable")
		return "", nil, false
	}
	return p.ID, store, true
}

func (h *Handler) handleGoogleCalendarStatus(w http.ResponseWriter, r *http.Request) {
	ownerID, store, ok := h.googleCalendarOwner(w, r)
	if !ok {
		return
	}
	conn, err := store.GoogleCalendarConnection(r.Context(), ownerID)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "query failed")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"googleCalendar": googleCalendarViewOf(conn)})
}

// safeReturnPath keeps an app-relative path (and its #fragment) for the
// post-connect redirect; anything else falls back to Scheduling › Availability.
func safeReturnPath(raw string) string {
	raw = strings.TrimSpace(raw)
	if raw == "" || len(raw) > 512 || !strings.HasPrefix(raw, "/") || strings.HasPrefix(raw, "//") ||
		strings.ContainsAny(raw, "\\") || strings.IndexFunc(raw, unicode.IsControl) >= 0 {
		return defaultGoogleCalendarReturn
	}
	parsed, err := url.Parse(raw)
	if err != nil || parsed.Scheme != "" || parsed.Host != "" || parsed.User != nil {
		return defaultGoogleCalendarReturn
	}
	out := parsed.EscapedPath()
	if parsed.Fragment != "" {
		out += "#" + parsed.EscapedFragment()
	}
	return out
}

func (h *Handler) handleGoogleCalendarConnect(w http.ResponseWriter, r *http.Request) {
	ownerID, store, ok := h.googleCalendarOwner(w, r)
	if !ok {
		return
	}
	cfg := googleCalendarOAuthConfig()
	if cfg == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "Google Calendar is not set up on this server")
		return
	}
	var body struct {
		ReturnTo string `json:"returnTo"`
	}
	if err := decodeBody(r, &body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid JSON")
		return
	}
	state, err := randomToken(32)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "connect failed")
		return
	}
	verifier := oauth2.GenerateVerifier()
	verifierEnc, err := sharedcrypto.EncryptSecretScoped(verifier, googleCalendarStateScope(ownerID, state))
	if err != nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "secret encryption not configured")
		return
	}
	expiresAt := time.Now().UTC().Add(googleCalendarStateTTL)
	if err := store.SaveGoogleCalendarOAuthState(r.Context(), googleCalendarStateHash(state), googleCalendarOAuthState{
		ProfileID: ownerID, VerifierEnc: verifierEnc, ReturnTo: safeReturnPath(body.ReturnTo), ExpiresAt: expiresAt,
	}); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "connect failed")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusCreated, map[string]any{
		"authorizationUrl": cfg.AuthCodeURL(state,
			oauth2.AccessTypeOffline,
			oauth2.SetAuthURLParam("prompt", "consent"),
			oauth2.S256ChallengeOption(verifier)),
		"expiresAt": expiresAt,
	})
}

// handleGoogleCalendarCallback finishes the OAuth round trip. The state is
// single-use and bound to the profile that started it, and the callback must
// arrive on that same signed-in session: otherwise someone could start a
// connect on their own account and have a victim's Google calendar attached.
func (h *Handler) handleGoogleCalendarCallback(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Referrer-Policy", "no-referrer")
	ctx := r.Context()
	store, ok := h.googleCalendarStore()
	cfg := googleCalendarOAuthConfig()
	if !ok || cfg == nil {
		redirectGoogleCalendarResult(w, r, defaultGoogleCalendarReturn, "unavailable")
		return
	}
	stateValue := strings.TrimSpace(r.URL.Query().Get("state"))
	if !googleCalendarStatePattern.MatchString(stateValue) {
		redirectGoogleCalendarResult(w, r, defaultGoogleCalendarReturn, "invalid_state")
		return
	}
	state, err := store.ConsumeGoogleCalendarOAuthState(ctx, googleCalendarStateHash(stateValue))
	if err != nil {
		slog.Error("calendly: consume google calendar state failed", "error", err)
	}
	if err != nil || state == nil {
		redirectGoogleCalendarResult(w, r, defaultGoogleCalendarReturn, "invalid_state")
		return
	}
	returnTo := state.ReturnTo
	p, code, _ := h.auth.ProfileFromRequest(ctx, r)
	if code != 0 || p == nil || p.IsAnonymous || p.ID != state.ProfileID {
		redirectGoogleCalendarResult(w, r, returnTo, "invalid_session")
		return
	}
	if r.URL.Query().Get("error") != "" {
		redirectGoogleCalendarResult(w, r, returnTo, "denied")
		return
	}
	authCode := strings.TrimSpace(r.URL.Query().Get("code"))
	if authCode == "" || len(authCode) > 4096 || strings.IndexFunc(authCode, unicode.IsControl) >= 0 {
		redirectGoogleCalendarResult(w, r, returnTo, "invalid_code")
		return
	}
	verifier, err := sharedcrypto.DecryptSecretScoped(state.VerifierEnc, googleCalendarStateScope(state.ProfileID, stateValue))
	if err != nil {
		redirectGoogleCalendarResult(w, r, returnTo, "server_error")
		return
	}
	tok, err := cfg.Exchange(oauthContext(ctx), authCode, oauth2.VerifierOption(verifier))
	if err != nil || tok.AccessToken == "" || tok.RefreshToken == "" {
		redirectGoogleCalendarResult(w, r, returnTo, "exchange_failed")
		return
	}
	previous, previousErr := store.GoogleCalendarConnection(ctx, state.ProfileID)
	saved := false
	accountEmail := ""
	defer func() {
		if saved {
			return
		}
		// Google ties one account's tokens to one grant, so revoking this unused
		// token would also revoke a live connection to the same account — a
		// failed reconnect must not disconnect the calendar that still works.
		if previousErr != nil || (previous != nil &&
			(accountEmail == "" || strings.EqualFold(previous.AccountEmail, accountEmail))) {
			return
		}
		revokeCtx, cancel := context.WithTimeout(context.Background(), 8*time.Second)
		defer cancel()
		revokeRawGoogleToken(revokeCtx, tok.RefreshToken)
	}()
	scopes := grantedScopes(tok)
	if !hasAllScopes(scopes, googleCalendarScopes) {
		redirectGoogleCalendarResult(w, r, returnTo, "insufficient_scope")
		return
	}
	accountEmail, err = googlePrimaryCalendarID(ctx, tok.AccessToken)
	if err != nil {
		redirectGoogleCalendarResult(w, r, returnTo, "connection_failed")
		return
	}
	enc, err := encryptGoogleCalendarCredential(state.ProfileID, googleCalendarCredential{
		AccessToken: tok.AccessToken, RefreshToken: tok.RefreshToken, Expiry: tok.Expiry,
	})
	if err != nil {
		redirectGoogleCalendarResult(w, r, returnTo, "server_error")
		return
	}
	if previousErr != nil {
		redirectGoogleCalendarResult(w, r, returnTo, "save_failed")
		return
	}
	if err := store.SaveGoogleCalendarConnection(ctx, googleCalendarConnection{
		ProfileID: state.ProfileID, AccountEmail: accountEmail, CredentialsEnc: enc, Scopes: scopes,
	}); err != nil {
		slog.Error("calendly: save google calendar connection failed", "profile_id", state.ProfileID, "error", err)
		redirectGoogleCalendarResult(w, r, returnTo, "save_failed")
		return
	}
	saved = true
	h.gcalBusy.forget(state.ProfileID)
	// Switching Google accounts: the old account's grant is no longer used.
	// (Same account: Google ties both tokens to one grant, so revoking the
	// old one would revoke the new one too.)
	if previous != nil && !strings.EqualFold(previous.AccountEmail, accountEmail) {
		revokeCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
		revokeGoogleCalendarGrant(revokeCtx, previous.ProfileID, previous.CredentialsEnc)
		cancel()
	}
	if n, err := store.EnqueueUpcomingCalendarSync(ctx, state.ProfileID, time.Now()); err != nil {
		slog.Warn("calendly: queue upcoming bookings for google calendar failed", "profile_id", state.ProfileID, "error", err)
	} else if n > 0 {
		slog.Info("calendly: queued upcoming bookings for google calendar", "profile_id", state.ProfileID, "count", n)
	}
	redirectGoogleCalendarResult(w, r, returnTo, "connected")
}

func revokeRawGoogleToken(ctx context.Context, token string) {
	if token == "" {
		return
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, googleCalendarRevokeURL,
		strings.NewReader(url.Values{"token": {token}}.Encode()))
	if err != nil {
		return
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	if resp, err := googleCalendarHTTPClient().Do(req); err == nil {
		resp.Body.Close()
	}
}

// redirectGoogleCalendarResult sends the browser back into the app with
// ?googleCalendar=<status> so the page can say what happened.
func redirectGoogleCalendarResult(w http.ResponseWriter, r *http.Request, returnTo, status string) {
	appURL, ok := trustedOrigin(config.LoadOrigins().AppURL)
	if !ok {
		httputil.WriteJSON(w, http.StatusOK, map[string]string{"googleCalendar": status})
		return
	}
	target, err := url.Parse(appURL + safeReturnPath(returnTo))
	if err != nil {
		httputil.WriteJSON(w, http.StatusOK, map[string]string{"googleCalendar": status})
		return
	}
	query := target.Query()
	query.Set("googleCalendar", status)
	target.RawQuery = query.Encode()
	http.Redirect(w, r, target.String(), http.StatusSeeOther)
}

func normalizeCalendarIDs(ids []string) ([]string, bool) {
	out := make([]string, 0, len(ids))
	seen := make(map[string]bool, len(ids))
	for _, id := range ids {
		id = strings.TrimSpace(id)
		if id == "" || len(id) > 512 || strings.IndexFunc(id, unicode.IsControl) >= 0 {
			return nil, false
		}
		if seen[id] {
			continue
		}
		seen[id] = true
		out = append(out, id)
	}
	return out, len(out) <= maxGoogleConflictCalendars
}

func (h *Handler) handleGoogleCalendarSettings(w http.ResponseWriter, r *http.Request) {
	ownerID, store, ok := h.googleCalendarOwner(w, r)
	if !ok {
		return
	}
	var body struct {
		CheckConflicts      *bool     `json:"checkConflicts"`
		ConflictCalendarIDs *[]string `json:"conflictCalendarIds"`
		AddBookings         *bool     `json:"addBookings"`
		WriteCalendarID     *string   `json:"writeCalendarId"`
	}
	if err := decodeBody(r, &body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid JSON")
		return
	}
	patch := googleCalendarSettingsPatch{CheckConflicts: body.CheckConflicts, AddBookings: body.AddBookings}
	if body.ConflictCalendarIDs != nil {
		ids, valid := normalizeCalendarIDs(*body.ConflictCalendarIDs)
		if !valid {
			httputil.WriteErr(w, http.StatusBadRequest, "pick up to 20 calendars")
			return
		}
		patch.ConflictCalendarIDs = &ids
	}
	if body.WriteCalendarID != nil {
		id := strings.TrimSpace(*body.WriteCalendarID)
		if ids, valid := normalizeCalendarIDs([]string{id}); !valid || len(ids) != 1 {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid calendar")
			return
		}
		patch.WriteCalendarID = &id
	}
	conn, err := store.GoogleCalendarConnection(r.Context(), ownerID)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "query failed")
		return
	}
	if conn == nil {
		httputil.WriteErr(w, http.StatusConflict, "Google Calendar is not connected")
		return
	}
	// Bookings are written with the events.owned scope, so the target must be
	// a calendar the owner owns; check before saving rather than failing every
	// booking later.
	if patch.WriteCalendarID != nil && *patch.WriteCalendarID != "primary" && *patch.WriteCalendarID != conn.WriteCalendarID {
		token, err := h.googleAccessToken(r.Context(), store, conn)
		if err != nil {
			writeGoogleCalendarError(w, err)
			return
		}
		calendars, err := listGoogleCalendars(r.Context(), token)
		if err != nil {
			writeGoogleCalendarError(w, err)
			return
		}
		owned := false
		for _, c := range calendars {
			if c.ID == *patch.WriteCalendarID && c.AccessRole == "owner" {
				owned = true
				break
			}
		}
		if !owned {
			httputil.WriteErr(w, http.StatusBadRequest, "pick a calendar you own")
			return
		}
	}
	updated, err := store.UpdateGoogleCalendarSettings(r.Context(), ownerID, patch)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "update failed")
		return
	}
	if updated == nil {
		httputil.WriteErr(w, http.StatusConflict, "Google Calendar is not connected")
		return
	}
	h.gcalBusy.forget(ownerID)
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"googleCalendar": googleCalendarViewOf(updated)})
}

func writeGoogleCalendarError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, errGoogleCalendarReauth):
		httputil.WriteErr(w, http.StatusConflict, "Reconnect Google Calendar to continue")
	case errors.Is(err, errGoogleCalendarForbidden):
		httputil.WriteErr(w, http.StatusConflict, "Google Calendar refused the request")
	default:
		httputil.WriteErr(w, http.StatusBadGateway, "Google Calendar is not responding; try again")
	}
}

type googleCalendarOption struct {
	ID       string `json:"id"`
	Summary  string `json:"summary"`
	Primary  bool   `json:"primary"`
	CanWrite bool   `json:"canWrite"`
	Color    string `json:"color"`
}

func (h *Handler) handleGoogleCalendarCalendars(w http.ResponseWriter, r *http.Request) {
	ownerID, store, ok := h.googleCalendarOwner(w, r)
	if !ok {
		return
	}
	conn, err := store.GoogleCalendarConnection(r.Context(), ownerID)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "query failed")
		return
	}
	if conn == nil {
		httputil.WriteErr(w, http.StatusConflict, "Google Calendar is not connected")
		return
	}
	token, err := h.googleAccessToken(r.Context(), store, conn)
	if err != nil {
		writeGoogleCalendarError(w, err)
		return
	}
	calendars, err := listGoogleCalendars(r.Context(), token)
	if err != nil {
		if errors.Is(err, errGoogleCalendarReauth) {
			_ = store.MarkGoogleCalendarReauth(r.Context(), ownerID, "Google Calendar access was revoked or expired. Reconnect to keep syncing.")
		}
		writeGoogleCalendarError(w, err)
		return
	}
	out := make([]googleCalendarOption, 0, len(calendars))
	for _, c := range calendars {
		out = append(out, googleCalendarOption{
			ID: c.ID, Summary: c.Summary, Primary: c.Primary, CanWrite: c.AccessRole == "owner", Color: c.BackgroundColor,
		})
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"calendars": out})
}

func (h *Handler) handleGoogleCalendarDisconnect(w http.ResponseWriter, r *http.Request) {
	ownerID, store, ok := h.googleCalendarOwner(w, r)
	if !ok {
		return
	}
	removed, err := store.DeleteGoogleCalendarConnection(r.Context(), ownerID)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "disconnect failed")
		return
	}
	h.gcalBusy.forget(ownerID)
	if removed != nil {
		revokeCtx, cancel := context.WithTimeout(r.Context(), 5*time.Second)
		revokeGoogleCalendarGrant(revokeCtx, removed.ProfileID, removed.CredentialsEnc)
		cancel()
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]any{
		"disconnected":   removed != nil,
		"googleCalendar": googleCalendarViewOf(nil),
	})
}
