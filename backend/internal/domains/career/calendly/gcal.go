package calendly

// Google Calendar for Scheduling. An owner connects one Google account; its
// busy times (on the calendars they pick) are taken out of their booking
// slots, and each confirmed booking is mirrored as an event in the calendar
// they pick. Busy lookups fail open: when Google is down, slots come from the
// weekly hours and LinearBits bookings alone, as they did before connecting.

import (
	"bytes"
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net"
	"net/http"
	"net/url"
	"os"
	"sort"
	"strings"
	"time"

	sharedcrypto "github.com/LinearBits/linear-bits/shared/crypto"
	"golang.org/x/oauth2"
)

const (
	googleScopeFreeBusy     = "https://www.googleapis.com/auth/calendar.events.freebusy"
	googleScopeCalendarList = "https://www.googleapis.com/auth/calendar.calendarlist.readonly"
	googleScopeEventsOwned  = "https://www.googleapis.com/auth/calendar.events.owned"

	googleCalendarStateTTL     = 10 * time.Minute
	googleCalendarHTTPTimeout  = 10 * time.Second
	googleCalendarBusyTimeout  = 4 * time.Second
	googleCalendarBusyCacheTTL = time.Minute
	// googleFreeBusyChunk keeps each freeBusy query to a span Google accepts;
	// a long booking window is asked for in pieces.
	googleFreeBusyChunk        = 56 * 24 * time.Hour
	maxGoogleFreeBusyChunks    = 8
	maxGoogleConflictCalendars = 20
	maxGoogleResponseBytes     = 1 << 20
	googleCalendarStatusActive = "active"
	googleCalendarStatusReauth = "reauth_required"
)

var googleCalendarScopes = []string{googleScopeFreeBusy, googleScopeCalendarList, googleScopeEventsOwned}

// Google endpoints are variables so tests can point them at an httptest server.
var (
	googleCalendarAuthURL   = "https://accounts.google.com/o/oauth2/v2/auth"
	googleCalendarTokenURL  = "https://oauth2.googleapis.com/token"
	googleCalendarRevokeURL = "https://oauth2.googleapis.com/revoke"
	googleCalendarAPIBase   = "https://www.googleapis.com/calendar/v3"
)

var (
	errGoogleCalendarReauth      = errors.New("google calendar access was revoked or expired")
	errGoogleCalendarUnavailable = errors.New("google calendar unavailable")
	errGoogleCalendarForbidden   = errors.New("google calendar refused the request")
)

// googleCalendarOAuthConfig is nil when the connector is not configured: the
// client id/secret are unset, or the API and app origins are not trusted.
// COOKIE_CROSS_SITE deployments cannot bind the callback to the session
// cookie, so they get no connector (same rule as storage integrations).
func googleCalendarOAuthConfig() *oauth2.Config {
	if v := strings.ToLower(strings.TrimSpace(os.Getenv("COOKIE_CROSS_SITE"))); v == "1" || v == "true" {
		return nil
	}
	apiBase, ok := trustedOrigin(os.Getenv("API_PUBLIC_URL"))
	if !ok {
		return nil
	}
	if _, ok := trustedOrigin(os.Getenv("APP_URL")); !ok {
		return nil
	}
	clientID := strings.TrimSpace(os.Getenv("GOOGLE_CALENDAR_CLIENT_ID"))
	clientSecret := strings.TrimSpace(os.Getenv("GOOGLE_CALENDAR_CLIENT_SECRET"))
	if clientID == "" || clientSecret == "" {
		return nil
	}
	return &oauth2.Config{
		ClientID:     clientID,
		ClientSecret: clientSecret,
		Endpoint: oauth2.Endpoint{
			AuthURL:   googleCalendarAuthURL,
			TokenURL:  googleCalendarTokenURL,
			AuthStyle: oauth2.AuthStyleInParams,
		},
		RedirectURL: apiBase + "/api/calendly/google-calendar/callback",
		Scopes:      googleCalendarScopes,
	}
}

// trustedOrigin accepts an https origin (or http on loopback) with no path,
// query, fragment or credentials, and returns it normalized.
func trustedOrigin(raw string) (string, bool) {
	parsed, err := url.Parse(strings.TrimSpace(raw))
	if err != nil || parsed.User != nil || parsed.Hostname() == "" || parsed.RawQuery != "" ||
		parsed.Fragment != "" || (parsed.Path != "" && parsed.Path != "/") {
		return "", false
	}
	ip := net.ParseIP(parsed.Hostname())
	localHTTP := parsed.Scheme == "http" && (parsed.Hostname() == "localhost" || (ip != nil && ip.IsLoopback()))
	if parsed.Scheme != "https" && !localHTTP {
		return "", false
	}
	return parsed.Scheme + "://" + parsed.Host, true
}

var sharedGoogleCalendarHTTPClient = func() *http.Client {
	tr := http.DefaultTransport.(*http.Transport).Clone()
	tr.MaxIdleConnsPerHost = 16
	return &http.Client{
		Timeout:   googleCalendarHTTPTimeout,
		Transport: tr,
		CheckRedirect: func(*http.Request, []*http.Request) error {
			return http.ErrUseLastResponse
		},
	}
}()

func googleCalendarHTTPClient() *http.Client {
	return sharedGoogleCalendarHTTPClient
}

func oauthContext(ctx context.Context) context.Context {
	return context.WithValue(ctx, oauth2.HTTPClient, googleCalendarHTTPClient())
}

func randomToken(n int) (string, error) {
	b := make([]byte, n)
	if _, err := io.ReadFull(rand.Reader, b); err != nil {
		return "", err
	}
	return base64.RawURLEncoding.EncodeToString(b), nil
}

func googleCalendarStateHash(state string) []byte {
	sum := sha256.Sum256([]byte(state))
	return sum[:]
}

func googleCalendarCredentialScope(profileID string) string {
	return "calendly/" + profileID + "/google-calendar"
}

func googleCalendarStateScope(profileID, state string) string {
	return googleCalendarCredentialScope(profileID) + "/oauth-state/" + fmt.Sprintf("%x", googleCalendarStateHash(state))
}

// googleCalendarCredential is the encrypted payload in credentials_enc.
type googleCalendarCredential struct {
	AccessToken  string    `json:"accessToken"`
	RefreshToken string    `json:"refreshToken"`
	Expiry       time.Time `json:"expiry"`
}

func encryptGoogleCalendarCredential(profileID string, cred googleCalendarCredential) ([]byte, error) {
	raw, err := json.Marshal(cred)
	if err != nil {
		return nil, err
	}
	return sharedcrypto.EncryptSecretScoped(string(raw), googleCalendarCredentialScope(profileID))
}

func decryptGoogleCalendarCredential(profileID string, enc []byte) (googleCalendarCredential, error) {
	var cred googleCalendarCredential
	plain, err := sharedcrypto.DecryptSecretScoped(enc, googleCalendarCredentialScope(profileID))
	if err != nil {
		return cred, err
	}
	if err := json.Unmarshal([]byte(plain), &cred); err != nil {
		return cred, errors.New("stored google calendar credential invalid")
	}
	return cred, nil
}

func grantedScopes(tok *oauth2.Token) []string {
	raw, _ := tok.Extra("scope").(string)
	return strings.Fields(raw)
}

func hasAllScopes(granted, required []string) bool {
	have := make(map[string]bool, len(granted))
	for _, s := range granted {
		have[s] = true
	}
	for _, s := range required {
		if !have[s] {
			return false
		}
	}
	return true
}

func (h *Handler) googleCalendarStore() (googleCalendarStore, bool) {
	store, ok := h.repo.(googleCalendarStore)
	return store, ok
}

// googleAccessToken returns a usable access token for the connection,
// refreshing and persisting it when it has expired. A refresh Google refuses
// (revoked access, deleted account) marks the connection for reconnecting.
func (h *Handler) googleAccessToken(ctx context.Context, store googleCalendarStore, conn *googleCalendarConnection) (string, error) {
	if conn.Status != googleCalendarStatusActive {
		return "", errGoogleCalendarReauth
	}
	cfg := googleCalendarOAuthConfig()
	if cfg == nil {
		return "", errGoogleCalendarUnavailable
	}
	cred, err := decryptGoogleCalendarCredential(conn.ProfileID, conn.CredentialsEnc)
	if err != nil {
		return "", err
	}
	current := &oauth2.Token{AccessToken: cred.AccessToken, RefreshToken: cred.RefreshToken, Expiry: cred.Expiry, TokenType: "Bearer"}
	if current.Valid() {
		return current.AccessToken, nil
	}
	fresh, err := cfg.TokenSource(oauthContext(ctx), current).Token()
	if err != nil {
		var re *oauth2.RetrieveError
		if errors.As(err, &re) && googleRefreshRevoked(re) {
			if markErr := store.MarkGoogleCalendarReauth(ctx, conn.ProfileID, "Google Calendar access was revoked or expired. Reconnect to keep syncing."); markErr != nil {
				slog.Warn("calendly: mark google calendar reauth failed", "profile_id", conn.ProfileID, "error", markErr)
			}
			conn.Status = googleCalendarStatusReauth
			return "", errGoogleCalendarReauth
		}
		return "", errGoogleCalendarUnavailable
	}
	next := googleCalendarCredential{AccessToken: fresh.AccessToken, RefreshToken: fresh.RefreshToken, Expiry: fresh.Expiry}
	if next.RefreshToken == "" {
		next.RefreshToken = cred.RefreshToken
	}
	if enc, err := encryptGoogleCalendarCredential(conn.ProfileID, next); err == nil {
		if err := store.UpdateGoogleCalendarCredential(ctx, conn.ProfileID, conn.CredentialsEnc, enc); err != nil {
			slog.Warn("calendly: persist refreshed google token failed", "profile_id", conn.ProfileID, "error", err)
		} else {
			conn.CredentialsEnc = enc
		}
	}
	return fresh.AccessToken, nil
}

// googleRefreshRevoked reports a refresh Google refused for this owner's grant.
// invalid_client and unauthorized_client (401) are this deployment's OAuth
// client being wrong: marking every owner for reconnect on a rotated secret
// left them all disconnected after the config was fixed.
func googleRefreshRevoked(re *oauth2.RetrieveError) bool {
	switch re.ErrorCode {
	case "invalid_grant":
		return true
	case "invalid_client", "unauthorized_client":
		return false
	}
	return re.Response != nil && re.Response.StatusCode == http.StatusUnauthorized
}

// googleAPI sends one Calendar API request. It returns the HTTP status for
// the caller to branch on (404/409/410); transport failures, throttling and
// 5xx come back as errGoogleCalendarUnavailable, 401 as errGoogleCalendarReauth.
func googleAPI(ctx context.Context, token, method, path string, query url.Values, body, out any) (int, error) {
	endpoint := googleCalendarAPIBase + path
	if len(query) > 0 {
		endpoint += "?" + query.Encode()
	}
	var reader io.Reader
	if body != nil {
		raw, err := json.Marshal(body)
		if err != nil {
			return 0, err
		}
		reader = bytes.NewReader(raw)
	}
	req, err := http.NewRequestWithContext(ctx, method, endpoint, reader)
	if err != nil {
		return 0, err
	}
	req.Header.Set("Authorization", "Bearer "+token)
	req.Header.Set("Accept", "application/json")
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	resp, err := googleCalendarHTTPClient().Do(req)
	if err != nil {
		return 0, errGoogleCalendarUnavailable
	}
	defer resp.Body.Close()
	raw, err := io.ReadAll(io.LimitReader(resp.Body, maxGoogleResponseBytes+1))
	if err != nil || len(raw) > maxGoogleResponseBytes {
		return resp.StatusCode, errGoogleCalendarUnavailable
	}
	switch {
	case resp.StatusCode == http.StatusUnauthorized:
		return resp.StatusCode, errGoogleCalendarReauth
	case resp.StatusCode == http.StatusTooManyRequests || resp.StatusCode >= 500:
		return resp.StatusCode, errGoogleCalendarUnavailable
	case resp.StatusCode == http.StatusForbidden:
		// Rate-limit 403s are retryable; anything else is a permission refusal.
		if bytes.Contains(raw, []byte("RateLimitExceeded")) || bytes.Contains(raw, []byte("rateLimitExceeded")) {
			return resp.StatusCode, errGoogleCalendarUnavailable
		}
		return resp.StatusCode, errGoogleCalendarForbidden
	case resp.StatusCode < 200 || resp.StatusCode >= 300:
		return resp.StatusCode, nil
	}
	if out != nil && len(raw) > 0 {
		if err := json.Unmarshal(raw, out); err != nil {
			return resp.StatusCode, errGoogleCalendarUnavailable
		}
	}
	return resp.StatusCode, nil
}

// googleCalendarListEntry is one calendar the owner can pick.
type googleCalendarListEntry struct {
	ID              string `json:"id"`
	Summary         string `json:"summary"`
	Primary         bool   `json:"primary"`
	AccessRole      string `json:"accessRole"`
	BackgroundColor string `json:"backgroundColor"`
}

func listGoogleCalendars(ctx context.Context, token string) ([]googleCalendarListEntry, error) {
	var out []googleCalendarListEntry
	pageToken := ""
	for page := 0; page < 5; page++ {
		q := url.Values{"maxResults": {"250"}, "minAccessRole": {"freeBusyReader"}}
		if pageToken != "" {
			q.Set("pageToken", pageToken)
		}
		var body struct {
			Items         []googleCalendarListEntry `json:"items"`
			NextPageToken string                    `json:"nextPageToken"`
		}
		status, err := googleAPI(ctx, token, http.MethodGet, "/users/me/calendarList", q, nil, &body)
		if err != nil {
			return nil, err
		}
		if status != http.StatusOK {
			return nil, errGoogleCalendarUnavailable
		}
		out = append(out, body.Items...)
		if body.NextPageToken == "" {
			break
		}
		pageToken = body.NextPageToken
	}
	sort.SliceStable(out, func(i, j int) bool {
		if out[i].Primary != out[j].Primary {
			return out[i].Primary
		}
		return strings.ToLower(out[i].Summary) < strings.ToLower(out[j].Summary)
	})
	return out, nil
}

// googlePrimaryCalendarID is the account's primary calendar id, which Google
// sets to the account's email address.
func googlePrimaryCalendarID(ctx context.Context, token string) (string, error) {
	var entry googleCalendarListEntry
	status, err := googleAPI(ctx, token, http.MethodGet, "/users/me/calendarList/primary", nil, nil, &entry)
	if err != nil {
		return "", err
	}
	if status != http.StatusOK || strings.TrimSpace(entry.ID) == "" {
		return "", errGoogleCalendarUnavailable
	}
	return strings.TrimSpace(entry.ID), nil
}

// queryGoogleFreeBusy returns the busy intervals across calendarIDs within
// [from, to). A calendar Google reports an error for (deleted, unshared) is
// skipped rather than failing the whole lookup.
func queryGoogleFreeBusy(ctx context.Context, token string, calendarIDs []string, from, to time.Time) ([]Slot, error) {
	items := make([]map[string]string, 0, len(calendarIDs))
	for _, id := range calendarIDs {
		items = append(items, map[string]string{"id": id})
	}
	var busy []Slot
	chunkStart := from.UTC()
	for chunk := 0; chunkStart.Before(to) && chunk < maxGoogleFreeBusyChunks; chunk++ {
		chunkEnd := minTime(chunkStart.Add(googleFreeBusyChunk), to.UTC())
		var body struct {
			Calendars map[string]struct {
				Busy []struct {
					Start time.Time `json:"start"`
					End   time.Time `json:"end"`
				} `json:"busy"`
			} `json:"calendars"`
		}
		status, err := googleAPI(ctx, token, http.MethodPost, "/freeBusy", nil, map[string]any{
			"timeMin": chunkStart.Format(time.RFC3339),
			"timeMax": chunkEnd.Format(time.RFC3339),
			"items":   items,
		}, &body)
		if err != nil {
			return nil, err
		}
		if status != http.StatusOK {
			return nil, errGoogleCalendarUnavailable
		}
		for _, cal := range body.Calendars {
			for _, b := range cal.Busy {
				if b.End.After(b.Start) {
					busy = append(busy, externalBusySlot(b.Start, b.End))
				}
			}
		}
		chunkStart = chunkEnd
	}
	return busy, nil
}

// externalBusySlot is a Google busy interval as a booked slot with no buffers
// of its own: the candidate's buffers still keep clear of it, but a Google
// meeting is not padded as if it were one of this event type's bookings.
func externalBusySlot(start, end time.Time) Slot {
	return Slot{StartUTC: start.UTC(), EndUTC: end.UTC(), HasOwnBuffers: true}
}

// carveInterval removes [start, end) from each busy interval. Rescheduling
// frees the booking's current time, but Google reports that booking's mirrored
// event as busy (merged with any meeting it touches), so the time is cut out.
func carveInterval(busy []Slot, start, end time.Time) []Slot {
	out := make([]Slot, 0, len(busy))
	for _, b := range busy {
		if !intervalsOverlap(b.StartUTC, b.EndUTC, start, end) {
			out = append(out, b)
			continue
		}
		if b.StartUTC.Before(start) {
			out = append(out, externalBusySlot(b.StartUTC, start))
		}
		if b.EndUTC.After(end) {
			out = append(out, externalBusySlot(end, b.EndUTC))
		}
	}
	return out
}
