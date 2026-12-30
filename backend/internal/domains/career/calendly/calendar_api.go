package calendly

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"net/url"
	"strings"
	"time"
	"unicode"

	"golang.org/x/oauth2"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/connectkit"
	sharedcrypto "github.com/LinearBits/linear-bits/shared/crypto"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

const (
	defaultCalendarReturn = "/interviews/scheduling#calendars"
	maxConflictCalendars  = 20
)

// calendarConnectionView is one provider as its owner sees it. Available says
// whether this server can connect the provider at all.
type calendarConnectionView struct {
	Provider               string     `json:"provider"`
	Name                   string     `json:"name"`
	Available              bool       `json:"available"`
	Connected              bool       `json:"connected"`
	AccountEmail           string     `json:"accountEmail"`
	Status                 string     `json:"status"`
	CheckConflicts         bool       `json:"checkConflicts"`
	ConflictCalendarIDs    []string   `json:"conflictCalendarIds"`
	AddBookings            bool       `json:"addBookings"`
	WriteCalendarID        string     `json:"writeCalendarId"`
	SyncAvailability       bool       `json:"syncAvailability"`
	AvailabilityCalendarID string     `json:"availabilityCalendarId"`
	AvailabilityPending    bool       `json:"availabilityPending"`
	AvailabilitySyncedAt   *time.Time `json:"availabilitySyncedAt"`
	LastError              string     `json:"lastError"`
	ConnectedAt            *time.Time `json:"connectedAt"`
}

type calendarConnectionResponse struct {
	Connection calendarConnectionView `json:"connection"`
}

func calendarViewOf(p calendarProvider, conn *calendarConnection) calendarConnectionView {
	view := calendarConnectionView{
		Provider: p.ID(), Name: p.Name(), Available: calendarOAuthClient(p) != nil, ConflictCalendarIDs: []string{},
	}
	if conn == nil {
		return view
	}
	view.Connected = true
	view.AccountEmail = conn.AccountEmail
	view.Status = conn.Status
	view.CheckConflicts = conn.CheckConflicts
	if conn.ConflictCalendarIDs != nil {
		view.ConflictCalendarIDs = conn.ConflictCalendarIDs
	}
	view.AddBookings = conn.AddBookings
	view.WriteCalendarID = conn.WriteCalendarID
	view.SyncAvailability = conn.SyncAvailability
	view.AvailabilityCalendarID = conn.AvailabilityCalendarID
	view.AvailabilityPending = conn.AvailabilityPending
	view.AvailabilitySyncedAt = conn.AvailabilitySyncedAt
	view.LastError = conn.LastError
	view.ConnectedAt = &conn.ConnectedAt
	return view
}

func (h *Handler) registerCalendarRoutes(mux httproute.Router) {
	user := httproute.With(mux, httproute.Access(httproute.User))
	// The OAuth callback authenticates by its signed state, not the session.
	delegated := httproute.With(mux, httproute.Access(httproute.Delegated))
	user.HandleFunc("GET /api/calendly/connections", h.handleCalendarConnections)
	user.HandleFunc("PATCH /api/calendly/connections/{provider}", h.handleCalendarSettings)
	user.HandleFunc("DELETE /api/calendly/connections/{provider}", h.handleCalendarDisconnect)
	user.HandleFunc("POST /api/calendly/connections/{provider}/connect", h.handleCalendarConnect)
	delegated.HandleFunc("GET /api/calendly/connections/{provider}/callback", h.handleCalendarCallback)
	user.HandleFunc("GET /api/calendly/connections/{provider}/calendars", h.handleCalendarList)
}

func (h *Handler) calendarOwner(w http.ResponseWriter, r *http.Request) (string, calendarStore, bool) {
	p, code, msg := h.owner(r.Context(), r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return "", nil, false
	}
	store, ok := h.calendarStore()
	if !ok {
		httputil.WriteErr(w, http.StatusNotImplemented, "calendar connections unavailable")
		return "", nil, false
	}
	return p.ID, store, true
}

// calendarRequest resolves the signed-in owner, the store and the provider the
// path names.
func (h *Handler) calendarRequest(w http.ResponseWriter, r *http.Request) (string, calendarStore, calendarProvider, bool) {
	ownerID, store, ok := h.calendarOwner(w, r)
	if !ok {
		return "", nil, nil, false
	}
	provider := calendarProviderByID(r.PathValue("provider"))
	if provider == nil {
		httputil.WriteErr(w, http.StatusNotFound, "unknown calendar provider")
		return "", nil, nil, false
	}
	return ownerID, store, provider, true
}

// connectedCalendar loads the owner's connection, answering 409 without one.
func connectedCalendar(w http.ResponseWriter, r *http.Request, store calendarStore, ownerID string, provider calendarProvider) (*calendarConnection, bool) {
	conn, err := store.CalendarConnection(r.Context(), ownerID, provider.ID())
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return nil, false
	}
	if conn == nil {
		httputil.WriteErr(w, http.StatusConflict, provider.Name()+" is not connected")
		return nil, false
	}
	return conn, true
}

func (h *Handler) handleCalendarConnections(w http.ResponseWriter, r *http.Request) {
	ownerID, store, ok := h.calendarOwner(w, r)
	if !ok {
		return
	}
	conns, err := store.CalendarConnections(r.Context(), ownerID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	views := make([]calendarConnectionView, 0, len(calendarProviders))
	for _, provider := range calendarProviders {
		var conn *calendarConnection
		for i := range conns {
			if conns[i].Provider == provider.ID() {
				conn = &conns[i]
			}
		}
		views = append(views, calendarViewOf(provider, conn))
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, struct {
		Connections []calendarConnectionView `json:"connections"`
	}{views})
}

func (h *Handler) handleCalendarConnect(w http.ResponseWriter, r *http.Request) {
	ownerID, store, provider, ok := h.calendarRequest(w, r)
	if !ok {
		return
	}
	client := calendarOAuthClient(provider)
	if client == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, provider.Name()+" is not set up on this server")
		return
	}
	var body struct {
		ReturnTo string `json:"returnTo"`
	}
	if err := decodeBody(r, &body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid JSON")
		return
	}
	state, err := connectkit.NewState()
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "connect failed")
		return
	}
	verifier := oauth2.GenerateVerifier()
	verifierEnc, err := sharedcrypto.EncryptSecretScoped(verifier, calendarStateScope(ownerID, provider.ID(), state))
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "secret encryption not configured")
		return
	}
	expiresAt := time.Now().UTC().Add(connectkit.StateTTL)
	if err := store.SaveCalendarOAuthState(r.Context(), connectkit.StateHash(state), calendarOAuthState{
		ProfileID: ownerID, Provider: provider.ID(), VerifierEnc: verifierEnc,
		ReturnTo: connectkit.SafeReturnPath(body.ReturnTo, defaultCalendarReturn), ExpiresAt: expiresAt,
	}); err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "connect failed")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusCreated, struct {
		AuthorizationURL string    `json:"authorizationUrl"`
		ExpiresAt        time.Time `json:"expiresAt"`
	}{client.AuthURL(state, verifier), expiresAt})
}

func calendarStateScope(profileID, provider, state string) string {
	return calendarCredentialScope(profileID, provider) + "/oauth-state/" + state
}

// handleCalendarCallback finishes the OAuth round trip and sends the browser
// back into the app with the outcome.
func (h *Handler) handleCalendarCallback(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Referrer-Policy", "no-referrer")
	provider := calendarProviderByID(r.PathValue("provider"))
	if provider == nil {
		httputil.WriteErr(w, http.StatusNotFound, "unknown calendar provider")
		return
	}
	returnTo, status := h.finishCalendarConnect(r, provider)
	redirectCalendarResult(w, r, provider, returnTo, status)
}

// finishCalendarConnect returns where to send the browser and what happened.
// The state is single-use and bound to the profile that started it, and the
// callback must arrive on that same signed-in session: otherwise someone could
// start a connect on their own account and have a victim's calendar attached.
func (h *Handler) finishCalendarConnect(r *http.Request, provider calendarProvider) (returnTo, status string) {
	ctx := r.Context()
	query := r.URL.Query()
	store, ok := h.calendarStore()
	client := calendarOAuthClient(provider)
	if !ok || client == nil {
		return defaultCalendarReturn, "unavailable"
	}
	stateValue := strings.TrimSpace(query.Get("state"))
	if !connectkit.ValidState(stateValue) {
		return defaultCalendarReturn, "invalid_state"
	}
	state, err := store.ConsumeCalendarOAuthState(ctx, connectkit.StateHash(stateValue))
	if err != nil {
		slog.ErrorContext(r.Context(), "calendly: consume calendar state failed", "error", err)
	}
	if err != nil || state == nil || state.Provider != provider.ID() {
		return defaultCalendarReturn, "invalid_state"
	}
	returnTo = state.ReturnTo
	p, code, _ := h.auth.ProfileFromRequest(ctx, r)
	if code != 0 || p == nil || p.IsAnonymous || p.ID != state.ProfileID {
		return returnTo, "invalid_session"
	}
	if imp, ok := h.auth.(interface{ IsImpersonating(context.Context) bool }); ok && imp.IsImpersonating(ctx) {
		return returnTo, "invalid_session"
	}
	if query.Get("error") != "" {
		return returnTo, "denied"
	}
	authCode := strings.TrimSpace(query.Get("code"))
	if authCode == "" || len(authCode) > 4096 || strings.IndexFunc(authCode, unicode.IsControl) >= 0 {
		return returnTo, "invalid_code"
	}
	verifier, err := sharedcrypto.DecryptSecretScoped(state.VerifierEnc, calendarStateScope(state.ProfileID, provider.ID(), stateValue))
	if err != nil {
		return returnTo, "server_error"
	}
	cred, scopes, err := client.Exchange(ctx, authCode, verifier)
	if err != nil {
		return returnTo, "exchange_failed"
	}
	return returnTo, h.saveCalendarGrant(ctx, store, client, provider, state.ProfileID, cred, scopes)
}

// saveCalendarGrant stores a fresh grant, withdrawing the grants it leaves
// unused: its own when it cannot be saved, or the one it replaces.
func (h *Handler) saveCalendarGrant(ctx context.Context, store calendarStore, client *connectkit.Client, provider calendarProvider, profileID string, cred connectkit.Credential, scopes []string) (status string) {
	previous, previousErr := store.CalendarConnection(ctx, profileID, provider.ID())
	accountEmail := ""
	saved := false
	defer func() {
		// A provider can tie one account's tokens to one grant, so revoking this
		// unused token would also revoke a live connection to the same account:
		// a failed reconnect must not disconnect the calendar that still works.
		if saved || previousErr != nil || (previous != nil &&
			(accountEmail == "" || strings.EqualFold(previous.AccountEmail, accountEmail))) {
			return
		}
		revokeCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 8*time.Second)
		defer cancel()
		provider.OAuth().Revoke(revokeCtx, cred)
	}()
	if !client.GrantsAll(scopes) {
		return "insufficient_scope"
	}
	account, err := provider.Account(ctx, cred.AccessToken)
	if err != nil {
		return "connection_failed"
	}
	accountEmail = account.Email
	sealed, err := cred.Seal(calendarCredentialScope(profileID, provider.ID()))
	if err != nil {
		return "server_error"
	}
	if previousErr != nil {
		return "save_failed"
	}
	// Switching accounts: clear the old calendar while its grant still works.
	switched := previous != nil && !strings.EqualFold(previous.AccountEmail, accountEmail)
	if switched {
		h.clearAvailability(ctx, store, *previous)
	}
	if err := store.SaveCalendarConnection(ctx, calendarConnection{
		ProfileID: profileID, Provider: provider.ID(), AccountEmail: accountEmail, CredentialsEnc: sealed, Scopes: scopes,
	}); err != nil {
		slog.ErrorContext(ctx, "calendly: save calendar connection failed", "profile_id", profileID, "provider", provider.ID(), "error", err)
		if switched {
			if qErr := store.QueueAvailabilitySync(ctx, profileID, provider.ID()); qErr != nil {
				slog.ErrorContext(ctx, "calendly: queue availability sync after failed switch", "profile_id", profileID, "provider", provider.ID(), "error", qErr)
			}
		}
		return "save_failed"
	}
	saved = true
	h.calendarBusy.forget(profileID)
	if switched {
		revokeCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
		revokeCalendarGrant(revokeCtx, provider, previous)
		cancel()
	}
	if n, err := store.EnqueueUpcomingCalendarSync(ctx, profileID, time.Now()); err != nil {
		slog.WarnContext(ctx, "calendly: queue upcoming bookings for calendar failed", "profile_id", profileID, "provider", provider.ID(), "error", err)
	} else if n > 0 {
		slog.InfoContext(ctx, "calendly: queued upcoming bookings for calendar", "profile_id", profileID, "provider", provider.ID(), "count", n)
	}
	return "connected"
}

func revokeCalendarGrant(ctx context.Context, provider calendarProvider, conn *calendarConnection) {
	cred, err := connectkit.OpenCredential(conn.CredentialsEnc, calendarCredentialScope(conn.ProfileID, conn.Provider))
	if err != nil {
		return
	}
	provider.OAuth().Revoke(ctx, cred)
}

// redirectCalendarResult sends the browser back into the app with
// ?connection=<provider>&connectionStatus=<status> so the page can say what
// happened.
func redirectCalendarResult(w http.ResponseWriter, r *http.Request, provider calendarProvider, returnTo, status string) {
	appURL, ok := connectkit.TrustedOrigin(config.LoadOrigins().AppURL)
	if ok {
		target, err := url.Parse(appURL + connectkit.SafeReturnPath(returnTo, defaultCalendarReturn))
		if err == nil {
			target.RawQuery = url.Values{"connection": {provider.ID()}, "connectionStatus": {status}}.Encode()
			http.Redirect(w, r, target.String(), http.StatusSeeOther) //nolint:gosec // G710: APP_URL plus a SafeReturnPath, never another origin
			return
		}
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]string{"connection": provider.ID(), "connectionStatus": status})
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
	return out, len(out) <= maxConflictCalendars
}

func (h *Handler) handleCalendarSettings(w http.ResponseWriter, r *http.Request) {
	ownerID, store, provider, ok := h.calendarRequest(w, r)
	if !ok {
		return
	}
	var body struct {
		CheckConflicts         *bool     `json:"checkConflicts"`
		ConflictCalendarIDs    *[]string `json:"conflictCalendarIds"`
		AddBookings            *bool     `json:"addBookings"`
		WriteCalendarID        *string   `json:"writeCalendarId"`
		SyncAvailability       *bool     `json:"syncAvailability"`
		AvailabilityCalendarID *string   `json:"availabilityCalendarId"`
	}
	if err := decodeBody(r, &body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid JSON")
		return
	}
	patch := calendarSettingsPatch{
		CheckConflicts: body.CheckConflicts, AddBookings: body.AddBookings, SyncAvailability: body.SyncAvailability,
	}
	if body.ConflictCalendarIDs != nil {
		ids, valid := normalizeCalendarIDs(*body.ConflictCalendarIDs)
		if !valid {
			httputil.WriteErr(w, http.StatusBadRequest, "pick up to 20 calendars")
			return
		}
		patch.ConflictCalendarIDs = &ids
	}
	for _, target := range []struct{ from, to **string }{
		{&body.WriteCalendarID, &patch.WriteCalendarID},
		{&body.AvailabilityCalendarID, &patch.AvailabilityCalendarID},
	} {
		if *target.from == nil {
			continue
		}
		ids, valid := normalizeCalendarIDs([]string{**target.from})
		if !valid || len(ids) != 1 {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid calendar")
			return
		}
		*target.to = &ids[0]
	}
	conn, ok := connectedCalendar(w, r, store, ownerID, provider)
	if !ok {
		return
	}
	// Check a newly picked calendar can be written to before saving it, rather
	// than failing every later event.
	var picked []string
	if patch.WriteCalendarID != nil && *patch.WriteCalendarID != conn.WriteCalendarID {
		picked = append(picked, *patch.WriteCalendarID)
	}
	if patch.AvailabilityCalendarID != nil && *patch.AvailabilityCalendarID != conn.AvailabilityCalendarID {
		picked = append(picked, *patch.AvailabilityCalendarID)
	}
	if !h.calendarsWritable(w, r, store, conn, picked) {
		return
	}
	updated, err := store.UpdateCalendarSettings(r.Context(), ownerID, provider.ID(), patch)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "update failed")
		return
	}
	if updated == nil {
		httputil.WriteErr(w, http.StatusConflict, provider.Name()+" is not connected")
		return
	}
	h.calendarBusy.forget(ownerID)
	httputil.WriteJSON(w, http.StatusOK, calendarConnectionResponse{calendarViewOf(provider, updated)})
}

// calendarsWritable answers 400 unless the owner can write to every id.
func (h *Handler) calendarsWritable(w http.ResponseWriter, r *http.Request, store calendarStore, conn *calendarConnection, ids []string) bool {
	unknown := make(map[string]bool, len(ids))
	for _, id := range ids {
		if id != primaryCalendarID {
			unknown[id] = true
		}
	}
	if len(unknown) == 0 {
		return true
	}
	calendars, err := h.listCalendars(r.Context(), store, conn)
	if err != nil {
		writeCalendarError(w, conn.Provider, err)
		return false
	}
	for _, c := range calendars {
		if c.CanWrite {
			delete(unknown, c.ID)
		}
	}
	if len(unknown) > 0 {
		httputil.WriteErr(w, http.StatusBadRequest, "pick a calendar you own")
		return false
	}
	return true
}

func (h *Handler) listCalendars(ctx context.Context, store calendarStore, conn *calendarConnection) ([]calendarInfo, error) {
	provider, token, err := h.openCalendar(ctx, store, conn)
	if err != nil {
		return nil, err
	}
	calendars, err := provider.Calendars(ctx, token)
	if errors.Is(err, connectkit.ErrReauth) {
		markCalendarReauth(ctx, store, conn)
	}
	return calendars, err
}

func writeCalendarError(w http.ResponseWriter, providerID string, err error) {
	name := "The calendar"
	if p := calendarProviderByID(providerID); p != nil {
		name = p.Name()
	}
	switch {
	case errors.Is(err, connectkit.ErrReauth):
		httputil.WriteErr(w, http.StatusConflict, "Reconnect "+name+" to continue")
	case errors.Is(err, errCalendarForbidden):
		httputil.WriteErr(w, http.StatusConflict, name+" refused the request")
	default:
		httputil.WriteErr(w, http.StatusBadGateway, name+" is not responding; try again")
	}
}

type calendarOption struct {
	ID       string `json:"id"`
	Summary  string `json:"summary"`
	Primary  bool   `json:"primary"`
	CanWrite bool   `json:"canWrite"`
	Color    string `json:"color"`
}

func (h *Handler) handleCalendarList(w http.ResponseWriter, r *http.Request) {
	ownerID, store, provider, ok := h.calendarRequest(w, r)
	if !ok {
		return
	}
	conn, ok := connectedCalendar(w, r, store, ownerID, provider)
	if !ok {
		return
	}
	calendars, err := h.listCalendars(r.Context(), store, conn)
	if err != nil {
		writeCalendarError(w, provider.ID(), err)
		return
	}
	options := make([]calendarOption, 0, len(calendars))
	for _, c := range calendars {
		options = append(options, calendarOption{ID: c.ID, Summary: c.Name, Primary: c.Primary, CanWrite: c.CanWrite, Color: c.Color})
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, struct {
		Calendars []calendarOption `json:"calendars"`
	}{options})
}

// handleCalendarDisconnect removes the grant first, so no worker starts on it,
// then clears the availability it wrote and withdraws it at the provider.
// Meetings already in the calendar stay: they are still happening.
func (h *Handler) handleCalendarDisconnect(w http.ResponseWriter, r *http.Request) {
	ownerID, store, provider, ok := h.calendarRequest(w, r)
	if !ok {
		return
	}
	removed, err := store.DeleteCalendarConnection(r.Context(), ownerID, provider.ID())
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "disconnect failed")
		return
	}
	h.calendarBusy.forget(ownerID)
	if removed != nil {
		// The grant is gone from here whether or not the browser waits.
		ctx := context.WithoutCancel(r.Context())
		h.clearAvailability(ctx, store, *removed)
		revokeCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
		revokeCalendarGrant(revokeCtx, provider, removed)
		cancel()
	}
	httputil.WriteJSON(w, http.StatusOK, calendarConnectionResponse{calendarViewOf(provider, nil)})
}
