package reminders

import (
	"context"
	"encoding/json"
	"errors"
	"html/template"
	"io"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/internal/platform/notificationemail"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/telemetry"
)

// Authenticator resolves the signed-in learner for the preference routes. The
// unsubscribe routes deliberately do not use it.
type Authenticator = identitykit.Authenticator

// ReminderStore is the persistence surface the reminder routes need.
// *ReminderRepository implements it; the seam keeps handler tests off Postgres.
type ReminderStore interface {
	Get(ctx context.Context, profileID string) (ReminderPreferences, error)
	Save(ctx context.Context, profileID string, in ReminderPreferences) (ReminderPreferences, error)
	OptOutByToken(ctx context.Context, token string) (bool, error)
}

// ReminderPreferences is the wire and storage shape of a learner's opt-in.
type ReminderPreferences struct {
	OptedIn         bool   `json:"optedIn"`
	Cadence         string `json:"cadence"`
	Timezone        string `json:"timezone"`
	QuietHoursStart string `json:"quietHoursStart"`
	QuietHoursEnd   string `json:"quietHoursEnd"`
}

// ReminderHandler serves the learner-facing opt-in API and the no-session
// unsubscribe route linked from every digest.
type ReminderHandler struct {
	repo  ReminderStore
	auth  Authenticator
	flags featureflags.Gate
}

// ReminderHandlerOption configures optional dependencies on a ReminderHandler.
type ReminderHandlerOption func(*ReminderHandler)

// WithFeatureGate wires the release flag gate for reminder opt-in routes.
func WithFeatureGate(flags featureflags.Gate) ReminderHandlerOption {
	return func(h *ReminderHandler) { h.flags = flags }
}

func NewReminderHandler(repo ReminderStore, auth Authenticator, opts ...ReminderHandlerOption) *ReminderHandler {
	h := &ReminderHandler{repo: repo, auth: auth}
	for _, opt := range opts {
		if opt != nil {
			opt(h)
		}
	}
	return h
}

func (h *ReminderHandler) Register(mux httproute.Router) {
	user := httproute.With(mux, httproute.Access(httproute.User))
	// The unsubscribe link authenticates by its signed token, not a session.
	delegated := httproute.With(mux, httproute.Access(httproute.Delegated))
	user.HandleFunc("GET /api/learning-reminders/preferences", h.handleGet)
	user.HandleFunc("PUT /api/learning-reminders/preferences", h.handleSave)
	// GET only renders a confirmation form. Mail clients and link scanners
	// prefetch GET, and a prefetch must not silently unsubscribe anybody.
	delegated.HandleFunc("GET /api/learning-reminders/unsubscribe", h.handleUnsubscribePage)
	delegated.HandleFunc("POST /api/learning-reminders/unsubscribe", h.handleUnsubscribe)
}

// UnsubscribeURL builds the link embedded in every digest. It is exported so
// the mail copy and the route cannot drift apart.
//
// baseURL must be THIS API's public origin, not the SPA's: the page it opens is
// rendered by handleUnsubscribePage below, and the frontend host serves no
// /api/* routes.
func UnsubscribeURL(baseURL, token string) string {
	base := strings.TrimRight(strings.TrimSpace(baseURL), "/")
	return base + "/api/learning-reminders/unsubscribe?token=" + template.URLQueryEscaper(token)
}

// learner resolves the signed-in learner, writing the refusal when there is
// none. The authenticator's own status is kept: collapsing a suspended account
// (403) or a profile-lookup outage (500) into 401 tells the client its session
// is gone, and it signs the learner out over a database blip.
func (h *ReminderHandler) learner(w http.ResponseWriter, r *http.Request) *identitykit.Profile {
	if h.auth == nil {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return nil
	}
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

func (h *ReminderHandler) handleGet(w http.ResponseWriter, r *http.Request) {
	learner := h.learner(w, r)
	if learner == nil {
		return
	}
	if h.repo == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "reminders unavailable")
		return
	}
	preferences, err := h.repo.Get(r.Context(), learner.ID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "reminders unavailable")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, preferences)
}

func writeReminderDecodeError(w http.ResponseWriter, err error) {
	var tooLarge *http.MaxBytesError
	if errors.As(err, &tooLarge) {
		httputil.WriteErr(w, http.StatusRequestEntityTooLarge, "request too large")
		return
	}
	httputil.WriteErr(w, http.StatusBadRequest, "invalid JSON body")
}

func (h *ReminderHandler) handleSave(w http.ResponseWriter, r *http.Request) {
	learner := h.learner(w, r)
	if learner == nil {
		return
	}
	var in ReminderPreferences
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4<<10))
	if err := dec.Decode(&in); err != nil {
		writeReminderDecodeError(w, err)
		return
	}
	if err := dec.Decode(&struct{}{}); err != io.EOF {
		writeReminderDecodeError(w, err)
		return
	}
	normalized, err := normalizeReminderPreferences(in)
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	// The operator release switch still fails closed when enabling. Turning
	// reminders OFF is always allowed so every learner can stop the mail.
	if normalized.OptedIn {
		if !featureflags.Enabled(r.Context(), h.flags, featureflags.Memorization) {
			w.Header().Set("Retry-After", "60")
			httputil.WriteErr(w, http.StatusServiceUnavailable, "memorization temporarily unavailable")
			return
		}
	}
	if h.repo == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "reminders unavailable")
		return
	}
	saved, err := h.repo.Save(r.Context(), learner.ID, normalized)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "reminders unavailable")
		return
	}
	telemetry.Event(r.Context(), "notification.review_digest.preference",
		"optedIn", saved.OptedIn, "cadence", saved.Cadence)
	httputil.WriteJSON(w, http.StatusOK, saved)
}

// normalizeReminderPreferences fails closed: an unrecognised cadence or an
// unloadable timezone is rejected rather than quietly coerced, because both
// decide when a stranger's inbox gets mail.
func normalizeReminderPreferences(in ReminderPreferences) (ReminderPreferences, error) {
	in.Cadence = strings.ToLower(strings.TrimSpace(in.Cadence))
	if in.Cadence == "" {
		in.Cadence = "daily"
	}
	if in.Cadence != "daily" && in.Cadence != "weekly" {
		return in, errInvalidCadence
	}
	in.Timezone = strings.TrimSpace(in.Timezone)
	if in.Timezone == "" {
		in.Timezone = "UTC"
	}
	if len(in.Timezone) > 64 {
		return in, errInvalidTimezone
	}
	if _, err := time.LoadLocation(in.Timezone); err != nil {
		return in, errInvalidTimezone
	}
	in.QuietHoursStart = strings.TrimSpace(in.QuietHoursStart)
	in.QuietHoursEnd = strings.TrimSpace(in.QuietHoursEnd)
	if (in.QuietHoursStart == "") != (in.QuietHoursEnd == "") {
		return in, errIncompleteQuietHours
	}
	if in.QuietHoursStart != "" {
		start, err := notificationemail.ParseClockMinute(in.QuietHoursStart)
		if err != nil {
			return in, errInvalidQuietHours
		}
		end, err := notificationemail.ParseClockMinute(in.QuietHoursEnd)
		if err != nil {
			return in, errInvalidQuietHours
		}
		// ScheduledAt refuses an empty-or-total quiet range. Accepting one here
		// would store a setting the scheduler can never satisfy: every enqueue
		// would error, the ledger claim would be released, and the learner would
		// silently never receive a digest while the worker retried forever.
		if start == end {
			return in, errEqualQuietHours
		}
	}
	return in, nil
}

func (h *ReminderHandler) handleUnsubscribePage(w http.ResponseWriter, r *http.Request) {
	serveUnsubscribePage(w, r, reminderUnsubscribeCopy)
}

func (h *ReminderHandler) handleUnsubscribe(w http.ResponseWriter, r *http.Request) {
	var optOut func(context.Context, string) (bool, error)
	if h.repo != nil {
		optOut = h.repo.OptOutByToken
	}
	serveUnsubscribe(w, r, reminderUnsubscribeCopy, optOut)
}

// unsubscribeCopy is everything that differs between the mail streams that
// share the no-session unsubscribe flow: the words on the page, the route the
// confirmation form posts back to, and the telemetry event.
type unsubscribeCopy struct {
	Eyebrow, Action, Button, Assurance   string
	IncompleteHeading, IncompleteMessage string
	ConfirmHeading, ConfirmMessage       string
	FailHeading, FailMessage             string
	DoneHeading, DoneMessage             string
	Event                                string
}

var reminderUnsubscribeCopy = unsubscribeCopy{
	Eyebrow:           "Review reminder preferences",
	Action:            "/api/learning-reminders/unsubscribe",
	Button:            "Turn off review reminders",
	Assurance:         "This page only changes review reminder emails. It never deletes your practice history or saved progress.",
	IncompleteHeading: "This reminder link is incomplete",
	IncompleteMessage: "Open the full link from your reminder email. You can also update review reminders from your LinearBits account settings.",
	ConfirmHeading:    "Turn off review reminders?",
	ConfirmMessage:    "You’ll stop receiving review reminder emails. Your practice history, saved progress, and review schedule will stay unchanged.",
	FailHeading:       "We couldn’t update your reminders",
	FailMessage:       "Nothing was changed. Please try the link again in a few minutes.",
	DoneHeading:       "Review reminders are turned off",
	DoneMessage:       "You won’t receive review reminder emails. You can turn them back on any time from your LinearBits account settings.",
	Event:             "notification.review_digest.unsubscribe",
}

// DripUnsubscribePath is the no-session route the onboarding mail links to.
const DripUnsubscribePath = "/api/learning-drip/unsubscribe"

var dripUnsubscribeCopy = unsubscribeCopy{
	Eyebrow:           "Getting-started emails",
	Action:            DripUnsubscribePath,
	Button:            "Stop getting-started emails",
	Assurance:         "This page only stops the getting-started and pricing emails. Account, billing and security mail still reaches you, and your progress is untouched.",
	IncompleteHeading: "This email link is incomplete",
	IncompleteMessage: "Open the full link from your email.",
	ConfirmHeading:    "Stop getting-started emails?",
	ConfirmMessage:    "You’ll stop receiving the onboarding tips and pricing emails sent after sign-up. Your practice history and saved progress stay unchanged.",
	FailHeading:       "We couldn’t update your email settings",
	FailMessage:       "Nothing was changed. Please try the link again in a few minutes.",
	DoneHeading:       "Getting-started emails are turned off",
	DoneMessage:       "You won’t receive these emails any more.",
	Event:             "notification.learn_drip.unsubscribe",
}

// DripOptOutStore records a learner's opt-out from the onboarding mail.
type DripOptOutStore interface {
	OptOutByToken(ctx context.Context, token string) (bool, error)
}

// DripUnsubscribeHandler serves the unsubscribe link in the onboarding mail.
type DripUnsubscribeHandler struct{ store DripOptOutStore }

func NewDripUnsubscribeHandler(store DripOptOutStore) *DripUnsubscribeHandler {
	return &DripUnsubscribeHandler{store: store}
}

func (h *DripUnsubscribeHandler) Register(mux httproute.Router) {
	// The unsubscribe link authenticates by its token, not a session.
	delegated := httproute.With(mux, httproute.Access(httproute.Delegated))
	// GET only renders a confirmation form: link scanners prefetch GET.
	delegated.HandleFunc("GET "+DripUnsubscribePath, func(w http.ResponseWriter, r *http.Request) {
		serveUnsubscribePage(w, r, dripUnsubscribeCopy)
	})
	delegated.HandleFunc("POST "+DripUnsubscribePath, func(w http.ResponseWriter, r *http.Request) {
		var optOut func(context.Context, string) (bool, error)
		if h != nil && h.store != nil {
			optOut = h.store.OptOutByToken
		}
		serveUnsubscribe(w, r, dripUnsubscribeCopy, optOut)
	})
}

func serveUnsubscribePage(w http.ResponseWriter, r *http.Request, copy unsubscribeCopy) {
	token := strings.TrimSpace(r.URL.Query().Get("token"))
	if token == "" {
		writeUnsubscribeHTML(w, http.StatusBadRequest, unsubscribeView{
			Copy: copy, Heading: copy.IncompleteHeading, Message: copy.IncompleteMessage,
		})
		return
	}
	writeUnsubscribeHTML(w, http.StatusOK, unsubscribeView{
		Copy: copy, Heading: copy.ConfirmHeading, Message: copy.ConfirmMessage, Token: token,
	})
}

const maxUnsubscribeTokenBytes = 256

func serveUnsubscribe(
	w http.ResponseWriter,
	r *http.Request,
	copy unsubscribeCopy,
	optOut func(context.Context, string) (bool, error),
) {
	incomplete := unsubscribeView{Copy: copy, Heading: copy.IncompleteHeading, Message: copy.IncompleteMessage}
	// Unauthenticated route: cap both browser and RFC 8058 form bodies rather
	// than inheriting ParseForm's 10MB default.
	r.Body = http.MaxBytesReader(w, r.Body, 4<<10)
	var parseErr error
	if strings.HasPrefix(strings.ToLower(r.Header.Get("Content-Type")), "multipart/form-data") {
		//nolint:gosec // G120: r.Body is bounded by http.MaxBytesReader above.
		parseErr = r.ParseMultipartForm(4 << 10)
	} else {
		parseErr = r.ParseForm()
	}
	queryToken := strings.TrimSpace(r.URL.Query().Get("token"))
	formToken := strings.TrimSpace(r.PostFormValue("token"))
	oneClick := queryToken != "" &&
		strings.TrimSpace(r.PostFormValue("List-Unsubscribe")) == "One-Click"
	token := formToken
	if oneClick {
		token = queryToken
	} else if queryToken != "" {
		// Header-aware receivers send the RFC marker after user consent. A
		// generic scanner that POSTs the body link without it must not mutate.
		token = ""
	}
	// No stored token holds a NUL or invalid UTF-8, or runs past 128 bytes.
	// Sent to Postgres, either failed the lookup (22021) and this public route
	// answered 500.
	if strings.IndexByte(token, 0) >= 0 || !utf8.ValidString(token) || len(token) > maxUnsubscribeTokenBytes {
		token = ""
	}
	if token == "" || optOut == nil || parseErr != nil {
		if oneClick {
			writeOneClickUnsubscribeStatus(w, http.StatusBadRequest)
			return
		}
		writeUnsubscribeHTML(w, http.StatusBadRequest, incomplete)
		return
	}
	changed, err := optOut(r.Context(), token)
	if err != nil {
		if oneClick {
			writeOneClickUnsubscribeStatus(w, http.StatusInternalServerError)
			return
		}
		writeUnsubscribeHTML(w, http.StatusInternalServerError, unsubscribeView{
			Copy: copy, Heading: copy.FailHeading, Message: copy.FailMessage,
		})
		return
	}
	telemetry.Event(r.Context(), copy.Event, "matched", changed, "oneClick", oneClick)
	// An unknown or already-used token gets the same wording as a successful
	// opt-out. The response must not be an oracle for guessing valid tokens, and
	// "you will not get these emails" is true either way.
	if oneClick {
		writeOneClickUnsubscribeStatus(w, http.StatusOK)
		return
	}
	writeUnsubscribeHTML(w, http.StatusOK, unsubscribeView{
		Copy: copy, Heading: copy.DoneHeading, Message: copy.DoneMessage,
	})
}

func writeOneClickUnsubscribeStatus(w http.ResponseWriter, status int) {
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Referrer-Policy", "no-referrer")
	w.Header().Set("X-Robots-Tag", "noindex, nofollow")
	w.WriteHeader(status)
}

type unsubscribeView struct {
	Copy    unsubscribeCopy
	Heading string
	Message string
	// Token is non-empty only on the confirmation page, where it is posted back.
	Token string
}

// unsubscribeTemplate is the page every reminder and onboarding email's
// unsubscribe link opens. It wears the same Sampled Line brand as the mail
// (backend/shared/mail): the mark, the tri-color rule, the mint eyebrow chip
// and the dark tile button, light first with a dark palette layered on.
var unsubscribeTemplate = template.Must(template.New("unsubscribe").Parse(`<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<meta name="color-scheme" content="light dark">
<meta name="theme-color" content="#eef4f3">
<title>{{.Heading}}</title>
<style>
:root{color-scheme:light dark;--canvas:#eef4f3;--card:#ffffff;--line:#d9e5e2;--ink:#0a1f1c;--body:#34504b;--faint:#536d68;--brand:#0b6e64;--chip:#e3f5f1;--chip-line:#bfe6de;--btn:#0b2522;--btn-ink:#e5fff9;--teal:#4fd3c4;--green:#3ad07f;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;background:var(--canvas);color:var(--ink)}
@media(prefers-color-scheme:dark){:root{--canvas:#061615;--card:#0b2522;--line:#1f4a44;--ink:#e5fff9;--body:#b9d4ce;--faint:#93b3ac;--brand:#58d1c3;--chip:#12352f;--chip-line:#1f4a44;--btn:#4fd3c4;--btn-ink:#061615}}
*{box-sizing:border-box}
body{min-height:100vh;margin:0;padding:clamp(1.25rem,5vw,4rem) 1rem;background:var(--canvas);-webkit-font-smoothing:antialiased}
main{width:min(100%,36rem);margin:0 auto}
.brand{display:flex;align-items:center;gap:.7rem;margin:0 0 1rem;padding:0 .25rem;color:var(--ink);font:700 1rem/1.2 "Space Mono",ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;letter-spacing:-.01em}
.brand svg{width:2rem;height:2rem;flex:none;border-radius:.5rem}
.brand .crumb{color:var(--faint);font:600 .875rem/1.2 inherit;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;letter-spacing:0}
.brand .crumb span{color:var(--line);margin-right:.45rem}
.card{overflow:hidden;border:1px solid var(--line);border-radius:1.25rem;background:var(--card);box-shadow:0 1px 2px rgba(6,22,21,.05),0 16px 40px rgba(6,22,21,.07)}
.rule{display:flex;height:4px}.rule i{flex:1;background:var(--teal)}.rule i:nth-child(2){flex:1.03;background:var(--green)}
.body{padding:clamp(1.5rem,5vw,2.4rem)}
.eyebrow{display:inline-flex;align-items:center;gap:.5rem;margin:0 0 .9rem;padding:.4rem .75rem .4rem .62rem;border:1px solid var(--chip-line);border-radius:999px;background:var(--chip);color:var(--brand);font-size:.69rem;font-weight:800;letter-spacing:.12em;text-transform:uppercase}
.eyebrow::before{content:"";width:.45rem;height:.45rem;border-radius:50%;background:var(--teal)}
h1{margin:0;color:var(--ink);font-size:clamp(1.55rem,5vw,1.85rem);font-weight:800;line-height:1.2;letter-spacing:-.025em}
.message{margin:.9rem 0 0;color:var(--body);font-size:1rem;line-height:1.65}
form{margin-top:1.6rem}
button{min-height:3rem;border:0;border-radius:999px;background:var(--btn);color:var(--btn-ink);cursor:pointer;font:inherit;font-weight:700;padding:.8rem 1.6rem;box-shadow:0 8px 20px rgba(6,22,21,.22);transition:transform .15s ease,box-shadow .15s ease}
button::after{content:"  \2192";color:var(--teal);font-weight:800}
@media(prefers-color-scheme:dark){button::after{color:var(--btn-ink)}}
button:hover{transform:translateY(-1px);box-shadow:0 10px 24px rgba(6,22,21,.28)}
button:active{transform:translateY(0)}
button:focus-visible{outline:3px solid var(--teal);outline-offset:3px}
.assurance{margin:1.5rem 0 0;padding:.85rem 1rem;border:1px solid var(--line);border-left:4px solid var(--teal);border-radius:.85rem;color:var(--body);font-size:.875rem;line-height:1.55}
footer{margin:1.1rem .25rem 0;color:var(--faint);font-size:.78rem;line-height:1.55;text-align:center}
@media(max-width:30rem){body{padding:1rem}.card{border-radius:1rem}button{width:100%}}
@media(prefers-reduced-motion:reduce){button{transition:none}button:hover{transform:none}}
</style>
</head><body><main>
<div class="brand" aria-label="LinearBits"><svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="14" fill="#0b2522"/><line x1="8" y1="56" x2="56" y2="8" stroke="#e5fff9" stroke-width="6" stroke-linecap="round"/><rect x="10" y="42" width="12" height="12" rx="1.5" fill="#4fd3c4"/><rect x="26" y="26" width="12" height="12" rx="1.5" fill="#3ad07f"/><rect x="42" y="10" width="12" height="12" rx="1.5" fill="#4fd3c4"/></svg><span>LinearBits</span><span class="crumb"><span>/</span>Email preferences</span></div>
<section class="card" aria-labelledby="page-title">
<div class="rule" aria-hidden="true"><i></i><i></i><i></i></div>
<div class="body">
<p class="eyebrow">{{.Copy.Eyebrow}}</p>
<h1 id="page-title">{{.Heading}}</h1>
<p class="message">{{.Message}}</p>
{{if .Token}}<form method="post" action="{{.Copy.Action}}">
<input type="hidden" name="token" value="{{.Token}}">
<button type="submit">{{.Copy.Button}}</button>
</form>{{end}}
<p class="assurance">{{.Copy.Assurance}}</p>
</div>
</section>
<footer>A memory system for algorithms, built by Linear Bits LLC.</footer>
</main></body></html>
`))

func writeUnsubscribeHTML(w http.ResponseWriter, status int, view unsubscribeView) {
	if view.Copy.Action == "" {
		view.Copy = reminderUnsubscribeCopy
	}
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	// The token is a bearer secret sitting in the URL. Keep it out of referrers,
	// out of caches and out of search indexes.
	w.Header().Set("Referrer-Policy", "no-referrer")
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("X-Robots-Tag", "noindex, nofollow")
	w.WriteHeader(status)
	_ = unsubscribeTemplate.Execute(w, view)
}
