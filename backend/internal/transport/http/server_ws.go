package server

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/app"
	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/realtime/hub"
	"github.com/LinearBits/linear-bits/realtime/ws"
	"github.com/LinearBits/linear-bits/shared/clientip"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// wsAdmission is what a /ws join reads before the upgrade: the caller's
// profile and the room's interview and board records. *app.Service implements
// it.
type wsAdmission interface {
	ProfileFromRequest(ctx context.Context, r *http.Request) (*identitykit.Profile, int, string)
	InterviewRoomAdmission(ctx context.Context, roomCode, profileID string) (allowed, isInterview bool, owner string, err error)
	CollabRoomAdmission(ctx context.Context, roomCode, profileID string, claim bool) (owner, refusal string, err error)
}

// wsAdmissionTimeout bounds those reads: /ws sits outside the /api route
// deadline, and a handshake must not wait on an exhausted pool for as long as
// its client stays connected. A variable so a test can shrink it.
var wsAdmissionTimeout = 5 * time.Second

func wsHandler(h *hub.Hub, allowed []string, api wsAdmission) http.HandlerFunc {
	return wsHandlerWithConfig(h, allowed, api, config.IsProduction(), clientip.ResolverFromEnv())
}

func wsHandlerWithConfig(h *hub.Hub, allowed []string, api wsAdmission, isProd bool, ipResolver clientip.Resolver) http.HandlerFunc {
	return wsHandlerWithSession(h, allowed, api, isProd, ipResolver, nil)
}

func wsHandlerWithSession(
	h *hub.Hub,
	allowed []string,
	api wsAdmission,
	isProd bool,
	ipResolver clientip.Resolver,
	withSession func(http.Handler) http.Handler,
) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet {
			httputil.WriteErr(w, http.StatusMethodNotAllowed, "method not allowed")
			return
		}
		origins := r.Header.Values("Origin")
		if len(origins) > 1 {
			httputil.WriteErr(w, http.StatusForbidden, "origin not allowed")
			return
		}
		origin := ""
		if len(origins) == 1 {
			origin = origins[0]
		}
		if !wsOriginAllowedFor(origin, allowed, isProd) {
			httputil.WriteErr(w, http.StatusForbidden, "origin not allowed")
			return
		}
		code := hub.NormalizeRoomCode(r.URL.Query().Get("room"))
		if code == "" {
			httputil.WriteErr(w, http.StatusBadRequest, "missing or invalid room code")
			return
		}
		admissionCtx, cancelAdmission := context.WithTimeout(r.Context(), wsAdmissionTimeout)
		defer cancelAdmission()
		serve := func(w http.ResponseWriter, r *http.Request) {
			// Derived from admissionCtx, and the only context the session is in.
			admissionCtx := r.Context()
			name := sanitizeName(r.URL.Query().Get("name"))
			// A caller without a session still uses a client-minted reconnect token,
			// namespaced (hub.GuestPID) so it can never equal a signed-in player's seat
			// key: those are raw profile ids, which are public, and sanitizePid strips
			// the ':' a forged prefix would need.
			pid := hub.GuestPID(sanitizePid(r.URL.Query().Get("pid")))
			// When a session cookie is present, bind pid to the signed-in profile so
			// a client cannot reclaim another player's host slot by spoofing ?pid=
			// (G005).
			var profileID string
			member := false
			if api != nil {
				p, status, msg := api.ProfileFromRequest(admissionCtx, r)
				switch {
				case status == 0 && p != nil:
					pid = sanitizePid(p.ID)
					profileID = p.ID
					member = !p.IsAnonymous
				case status == 0 || status == http.StatusUnauthorized:
					// Unauthenticated caller joins as a guest with a client-minted pid.
				case status >= http.StatusInternalServerError:
					httputil.WriteErr(w, http.StatusServiceUnavailable, "admission unavailable")
					return
				default:
					if strings.TrimSpace(msg) == "" {
						msg = http.StatusText(status)
					}
					httputil.WriteErr(w, status, msg)
					return
				}
			}
			// Interview personal rooms require host ownership or an approved guest
			// before the WebSocket upgrade — pending joiners wait over REST.
			isInterview := false
			owner := ""
			if api != nil {
				allowedJoin, interview, interviewOwner, err := api.InterviewRoomAdmission(admissionCtx, code, profileID)
				if err != nil {
					if errors.Is(err, context.DeadlineExceeded) {
						httputil.LogAndWriteErrForRequest(w, r, err, http.StatusGatewayTimeout, "admission timed out")
						return
					}
					httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "admission unavailable")
					return
				}
				if interview && !allowedJoin {
					httputil.WriteErr(w, http.StatusForbidden, "waiting for host approval")
					return
				}
				isInterview = interview
				// The interviewer holds the host seat whoever opens the room first;
				// sanitised like the pid their own session is seated under.
				owner = sanitizePid(interviewOwner)
			}
			membersOnly := !isInterview && r.URL.Query().Get("members") == "1"
			// Any other room may be a freeform board with a record: its owner holds
			// the host seat, and a member the owner removed, or anyone while the
			// owner has it closed, is refused (after the upgrade, so the client
			// hears why and stops reconnecting). A signed-in member opening a
			// brand-new board records it as theirs.
			refusal := ""
			seedLocked := false
			if api != nil && !isInterview {
				var (
					boardOwner       string
					refused          string
					boardMembersOnly bool
					boardLocked      bool
					err              error
				)
				claim := membersOnly && member && isWebSocketUpgradeRequest(r)
				if infoAPI, ok := api.(interface {
					CollabRoomAdmissionInfo(ctx context.Context, roomCode, profileID string, claim bool) (owner, refusal string, membersOnly, locked bool, err error)
				}); ok {
					boardOwner, refused, boardMembersOnly, boardLocked, err = infoAPI.CollabRoomAdmissionInfo(admissionCtx, code, profileID, claim)
				} else {
					boardOwner, refused, err = api.CollabRoomAdmission(admissionCtx, code, profileID, claim)
				}
				if err != nil {
					if errors.Is(err, context.DeadlineExceeded) {
						httputil.LogAndWriteErrForRequest(w, r, err, http.StatusGatewayTimeout, "admission timed out")
						return
					}
					httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "admission unavailable")
					return
				}
				if boardOwner != "" {
					owner = sanitizePid(boardOwner)
				}
				if boardMembersOnly {
					membersOnly = true
				}
				seedLocked = boardLocked
				refusal = refused
			}
			opts := hub.JoinOptions{
				Capacity:    parseCapacity(r.URL.Query().Get("cap")),
				AsSpectator: r.URL.Query().Get("role") == "spectator",
				// A collaboration board (?members=1, or any already-claimed board
				// record) is for signed-in accounts, which the hub enforces for
				// every later joiner of the room as well. An interview's own
				// admission above lets approved candidates in without one, so the
				// flag is never honoured on an interview's code.
				MembersOnly: membersOnly,
				Member:      member,
				Owner:       owner,
				ClientIP:    ipResolver.LimitKey(r),
				Refusal:     refusal,
				Locked:      seedLocked,
			}

			cancelAdmission()
			conn, err := ws.Upgrade(w, r)
			if err != nil {
				slog.WarnContext(r.Context(), "upgrade failed", "request_id", r.Header.Get("X-Request-ID"), "error", err)
				return
			}
			slog.InfoContext(r.Context(), "room connected", "request_id", r.Header.Get("X-Request-ID"), "spectator", opts.AsSpectator, "authenticated", profileID != "", "members_only", opts.MembersOnly)
			hub.Serve(h, conn, code, name, pid, opts)
			slog.InfoContext(r.Context(), "room disconnected", "request_id", r.Header.Get("X-Request-ID"))
		}
		admitted := r.WithContext(admissionCtx)
		if withSession != nil {
			withSession(http.HandlerFunc(serve)).ServeHTTP(w, admitted)
			return
		}
		serve(w, admitted)
	}
}

// newCodeHandler mints room codes. A signed-in caller's code is reserved to
// them in the hub, which is what lets PATCH /api/interviews bind it; a guest
// still gets a plain code for arcade and collab rooms. api may be nil.
func newCodeHandler(h *hub.Hub, api *app.Service) http.HandlerFunc {
	return issuingCodeHandler(h, api.SessionContextMiddleware, func(r *http.Request) string {
		p, status, _ := api.ProfileFromRequest(r.Context(), r)
		if status != 0 || p == nil || p.IsAnonymous {
			return ""
		}
		return p.ID
	})
}

type newRoomCodeResponse struct {
	Code string `json:"code"`
}

func issuingCodeHandler(
	h *hub.Hub,
	withSession func(http.Handler) http.Handler,
	issuer func(*http.Request) string,
) http.HandlerFunc {
	mint := withSession(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		// A reserved code is per caller; no shared cache may replay it.
		w.Header().Set("Cache-Control", "no-store")
		httputil.WriteJSON(w, http.StatusOK, newRoomCodeResponse{Code: h.FreshCodeFor(issuer(r))})
	}))
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet {
			httputil.WriteErr(w, http.StatusMethodNotAllowed, "method not allowed")
			return
		}
		mint.ServeHTTP(w, r)
	}
}

// sanitizeName trims a display name and caps its length so a peer cannot inject
// huge or control-laden strings into the other player's UI.
func sanitizeName(raw string) string {
	name := strings.TrimSpace(raw)
	if name == "" {
		return ""
	}
	clean := true
	for i := 0; i < len(name); i++ {
		b := name[i]
		if b < 0x20 || b >= 0x7f {
			clean = false
			break
		}
	}
	if clean {
		if len(name) > 24 {
			return name[:24]
		}
		return name
	}
	// C1 controls and the bidi embedding/override/isolate characters go too: an
	// override reorders everything the other player's UI renders after the name.
	name = strings.TrimSpace(strings.Map(func(r rune) rune {
		if r < 0x20 || (r >= 0x7f && r <= 0x9f) ||
			(r >= 0x202a && r <= 0x202e) || (r >= 0x2066 && r <= 0x2069) {
			return -1
		}
		return r
	}, name))
	runes := []rune(name)
	if len(runes) > 24 {
		runes = runes[:24]
	}
	return string(runes)
}

// parseCapacity reads the optional ?cap= room-size hint. A missing or invalid
// value yields 0, which the hub reads as "use the default capacity"; the hub
// clamps any out-of-range number to its own [min,max] bounds.
func parseCapacity(raw string) int {
	if raw == "" {
		return 0
	}
	n, err := strconv.Atoi(raw)
	if err != nil || n < 0 {
		return 0
	}
	return n
}

// sanitizePid keeps only URL-safe id characters and caps the length; the pid is
// an opaque reconnect token. When a session cookie is present, wsHandler
// overrides the client value with the signed-in profile id (G005); otherwise it
// namespaces the token. The ':' of that namespace is not in the kept set, so a
// client cannot send it.
func sanitizePid(raw string) string {
	if raw == "" {
		return ""
	}
	clean := true
	for i := 0; i < len(raw); i++ {
		b := raw[i]
		if !((b >= 'a' && b <= 'z') || (b >= 'A' && b <= 'Z') || (b >= '0' && b <= '9') || b == '-' || b == '_') {
			clean = false
			break
		}
	}
	if clean {
		if len(raw) > 40 {
			return raw[:40]
		}
		return raw
	}
	pid := strings.Map(func(r rune) rune {
		switch {
		case r >= 'a' && r <= 'z', r >= 'A' && r <= 'Z', r >= '0' && r <= '9', r == '-', r == '_':
			return r
		default:
			return -1
		}
	}, raw)
	if len(pid) > 40 {
		pid = pid[:40]
	}
	return pid
}

// isWebSocketUpgradeRequest verifies the request carries a genuine RFC 6455
// WebSocket upgrade handshake before allowing it to claim an unrecorded board.
func isWebSocketUpgradeRequest(r *http.Request) bool {
	if r == nil || r.Method != http.MethodGet {
		return false
	}
	if !headerContainsToken(r.Header, "Upgrade", "websocket") {
		return false
	}
	if !headerContainsToken(r.Header, "Connection", "upgrade") {
		return false
	}
	return strings.TrimSpace(r.Header.Get("Sec-WebSocket-Key")) != ""
}

func headerContainsToken(h http.Header, key, want string) bool {
	for _, raw := range h.Values(key) {
		for _, part := range strings.Split(raw, ",") {
			if strings.EqualFold(strings.TrimSpace(part), want) {
				return true
			}
		}
	}
	return false
}
