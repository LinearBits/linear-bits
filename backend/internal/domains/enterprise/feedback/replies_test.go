package feedback

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type stubReplyStore struct {
	added     []Reply
	threads   map[string][]Reply
	reopened  []string
	delivered map[string]bool
}

func newStubReplyStore() *stubReplyStore {
	return &stubReplyStore{threads: map[string][]Reply{}, delivered: map[string]bool{}}
}

func (s *stubReplyStore) AddReply(_ context.Context, feedbackID string, rp Reply) (Reply, error) {
	if rp.idempotencyKey != "" {
		for _, prior := range s.added {
			if prior.FeedbackID == feedbackID && prior.AuthorRole == rp.AuthorRole && prior.idempotencyKey == rp.idempotencyKey {
				if prior.Body != rp.Body {
					return Reply{}, errReplyKeyReused
				}
				prior.replayed = true
				return prior, nil
			}
		}
	}
	rp.ID = "reply-" + feedbackID
	rp.FeedbackID = feedbackID
	rp.CreatedAt = time.Unix(0, 0).UTC()
	s.added = append(s.added, rp)
	s.threads[feedbackID] = append(s.threads[feedbackID], rp)
	return rp, nil
}

func (s *stubReplyStore) ListReplies(_ context.Context, ids []string) (map[string][]Reply, error) {
	out := map[string][]Reply{}
	for _, id := range ids {
		if thread, ok := s.threads[id]; ok {
			out[id] = thread
		}
	}
	return out, nil
}

func (s *stubReplyStore) MarkReplyDelivery(_ context.Context, replyID string, sentAt *time.Time, _ string) error {
	s.delivered[replyID] = sentAt != nil
	return nil
}

func (s *stubReplyStore) ReopenForReporterReply(_ context.Context, feedbackID string) error {
	s.reopened = append(s.reopened, feedbackID)
	return nil
}

type stubReplyMailer struct {
	sentTo []string
	msgs   []SupportReplyMail
	err    error
	ctxErr error
}

func (stubReplyMailer) Available() bool { return true }

func (m *stubReplyMailer) SendSupportReply(ctx context.Context, to string, msg SupportReplyMail) error {
	m.ctxErr = ctx.Err()
	m.sentTo = append(m.sentTo, to)
	m.msgs = append(m.msgs, msg)
	return m.err
}

func ownedItem(profileID string) Item {
	id := profileID
	return Item{
		ID: "ticket-1", Reference: "FB-ABC234", ProfileID: &id,
		ProfileEmail: "ada@example.com", Kind: "bug", Status: "new",
		Message: "the run button does nothing", App: "pad",
	}
}

func replyHandler(t *testing.T, actor *identitykit.Profile, item Item) (*Handler, *stubReplyStore, *stubReplyMailer, *http.ServeMux) {
	t.Helper()
	store := &stubStore{item: item}
	replies := newStubReplyStore()
	mailer := &stubReplyMailer{}
	h := NewHandler(store, stubAuth{p: actor}, logNotifier{},
		WithReplyStore(replies),
		WithReplyMailer(mailer),
		WithAppBaseURL("https://app.example.com/"),
	)
	mux := http.NewServeMux()
	h.Register(mux)
	return h, replies, mailer, mux
}

func postReply(mux *http.ServeMux, path, body string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(http.MethodPost, path, strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	return rec
}

// A reporter must never be able to read or write another person's ticket, and
// the refusal must not confirm the ticket exists.
func TestReporterCannotReplyToSomeoneElsesTicket(t *testing.T) {
	intruder := &identitykit.Profile{ID: "mallory"}
	_, replies, _, mux := replyHandler(t, intruder, ownedItem("ada"))

	rec := postReply(mux, "/api/feedback/ticket-1/reply", `{"body":"give me access"}`)
	if rec.Code != http.StatusNotFound {
		t.Fatalf("got %d, want 404 for another reporter's ticket", rec.Code)
	}
	if len(replies.added) != 0 {
		t.Fatalf("a reply was written to a ticket the caller does not own: %+v", replies.added)
	}
}

func TestReporterReplyRequiresSignIn(t *testing.T) {
	_, _, _, mux := replyHandler(t, nil, ownedItem("ada"))
	if rec := postReply(mux, "/api/feedback/ticket-1/reply", `{"body":"hi"}`); rec.Code != http.StatusUnauthorized {
		t.Fatalf("got %d, want 401", rec.Code)
	}
}

func TestReporterReplyReopensAClosedTicket(t *testing.T) {
	item := ownedItem("ada")
	item.Status = "resolved"
	resolved := time.Unix(0, 0).UTC()
	item.ResolvedAt = &resolved

	_, replies, _, mux := replyHandler(t, &identitykit.Profile{ID: "ada"}, item)
	if rec := postReply(mux, "/api/feedback/ticket-1/reply", `{"body":"still broken"}`); rec.Code != http.StatusCreated {
		t.Fatalf("got %d, want 201: %s", rec.Code, rec.Body.String())
	}
	if len(replies.reopened) != 1 || replies.reopened[0] != "ticket-1" {
		t.Fatalf("a follow-up on a resolved ticket did not reopen it: %+v", replies.reopened)
	}
}

func TestReporterReplyIsRedactedInTheResponse(t *testing.T) {
	_, _, _, mux := replyHandler(t, &identitykit.Profile{ID: "ada"}, ownedItem("ada"))
	rec := postReply(mux, "/api/feedback/ticket-1/reply", `{"body":"here is a screenshot"}`)

	var body map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("response is not JSON: %v", err)
	}
	// emailSent / emailError are operator bookkeeping about our mail provider.
	if sent, ok := body["emailSent"]; ok && sent == true {
		t.Fatal("reporter-facing reply leaked operator delivery state")
	}
	if _, ok := body["emailError"]; ok {
		t.Fatal("reporter-facing reply leaked a delivery error")
	}
}

func TestOperatorReplyRequiresAdmin(t *testing.T) {
	_, replies, _, mux := replyHandler(t, &identitykit.Profile{ID: "ada"}, ownedItem("ada"))
	rec := postReply(mux, "/api/admin/feedback/ticket-1/reply", `{"body":"we shipped a fix"}`)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("got %d, want 403 for a non-admin", rec.Code)
	}
	if len(replies.added) != 0 {
		t.Fatal("a non-admin wrote an operator reply")
	}
}

func TestOperatorReplyEmailsTheReporterAndRecordsDelivery(t *testing.T) {
	admin := &identitykit.Profile{ID: "op-1", IsAdmin: true, AdminRole: "owner", DisplayName: "Sam Okafor"}
	_, replies, mailer, mux := replyHandler(t, admin, ownedItem("ada"))

	rec := postReply(mux, "/api/admin/feedback/ticket-1/reply", `{"body":"fixed in today's build"}`)
	if rec.Code != http.StatusCreated {
		t.Fatalf("got %d, want 201: %s", rec.Code, rec.Body.String())
	}
	if len(mailer.sentTo) != 1 || mailer.sentTo[0] != "ada@example.com" {
		t.Fatalf("reply was not emailed to the reporter: %+v", mailer.sentTo)
	}
	if got := mailer.msgs[0].ThreadURL; got != "https://app.example.com/profile#support" {
		t.Fatalf("thread deep link = %q", got)
	}
	if !replies.delivered["reply-ticket-1"] {
		t.Fatal("a delivered reply was not marked as sent")
	}
	var response Reply
	if err := json.NewDecoder(rec.Body).Decode(&response); err != nil {
		t.Fatal(err)
	}
	if !response.EmailSent || response.EmailError != "" {
		t.Fatalf("delivery response=%+v, want emailSent=true", response)
	}
	// Staff surnames are not the reporter's business.
	if name := replies.added[0].AuthorName; name != "Sam" {
		t.Fatalf("operator display name = %q, want the first name only", name)
	}
}

func TestOperatorReplyRefusesAnUnfilledBlank(t *testing.T) {
	admin := &identitykit.Profile{ID: "op-1", IsAdmin: true, AdminRole: "owner"}
	for body, blank := range map[string]string{
		"Until it is ready, this works: {{workaround}}": "{{workaround}}",
		"We sent {{ amount }} back.":                    "{{ amount }}",
		"See you on [[Next reply by]].":                 "[[Next reply by]]",
		"Run `ls`, then {{workaround}}":                 "{{workaround}}",
		"Use `{{ user.id }}` in the page.":              "",
		"```\n{{#if x}}\nif [[ -f app.log ]]\n```":      "",
		"Use a[i][j], {x} and {\"a\": {\"b\": 1}}.":     "",
	} {
		_, replies, mailer, mux := replyHandler(t, admin, ownedItem("ada"))
		payload, err := json.Marshal(map[string]string{"body": body})
		if err != nil {
			t.Fatal(err)
		}
		rec := postReply(mux, "/api/admin/feedback/ticket-1/reply", string(payload))
		if blank == "" {
			if rec.Code != http.StatusCreated {
				t.Errorf("%q: got %d, want 201: %s", body, rec.Code, rec.Body.String())
			}
			continue
		}
		if rec.Code != http.StatusBadRequest || !strings.Contains(rec.Body.String(), "fill in "+blank+" before you send this") {
			t.Errorf("%q: got %d %s, want 400 naming %s", body, rec.Code, rec.Body.String(), blank)
		}
		if len(replies.added) != 0 || len(mailer.sentTo) != 0 {
			t.Errorf("%q: stored %d and mailed %v", body, len(replies.added), mailer.sentTo)
		}
	}
}

func TestReporterReplyMayHoldBraces(t *testing.T) {
	_, replies, _, mux := replyHandler(t, &identitykit.Profile{ID: "ada"}, ownedItem("ada"))
	rec := postReply(mux, "/api/feedback/ticket-1/reply", `{"body":"the page shows {{name}}"}`)
	if rec.Code != http.StatusCreated || len(replies.added) != 1 {
		t.Fatalf("got %d with %d stored, want the reporter's words kept: %s", rec.Code, len(replies.added), rec.Body.String())
	}
}

func TestOperatorReplyMailOutlivesTheOperatorsRequest(t *testing.T) {
	admin := &identitykit.Profile{ID: "op-1", IsAdmin: true, AdminRole: "owner"}
	h, replies, mailer, _ := replyHandler(t, admin, ownedItem("ada"))
	ctx, cancel := context.WithCancel(context.Background())
	cancel() // the operator closed the tab
	got := h.deliverOperatorReply(ctx, ownedItem("ada"), Reply{ID: "reply-ticket-1"})
	if mailer.ctxErr != nil || !got.EmailSent || !replies.delivered["reply-ticket-1"] {
		t.Fatalf("send ctx err=%v sent=%v recorded=%v; a closed tab must not abort or misrecord the mail",
			mailer.ctxErr, got.EmailSent, replies.delivered["reply-ticket-1"])
	}
}

func TestOperatorReplyReturnsEmailDeliveryFailure(t *testing.T) {
	admin := &identitykit.Profile{ID: "op-1", IsAdmin: true, AdminRole: "owner"}
	_, replies, mailer, mux := replyHandler(t, admin, ownedItem("ada"))
	mailer.err = errors.New("smtp unavailable")

	rec := postReply(mux, "/api/admin/feedback/ticket-1/reply", `{"body":"the reply is still durable"}`)
	if rec.Code != http.StatusCreated {
		t.Fatalf("got %d, want 201: %s", rec.Code, rec.Body.String())
	}
	var response Reply
	if err := json.NewDecoder(rec.Body).Decode(&response); err != nil {
		t.Fatal(err)
	}
	if response.EmailSent || response.EmailError != "smtp unavailable" {
		t.Fatalf("delivery response=%+v, want the mail failure", response)
	}
	if len(replies.added) != 1 || replies.delivered[response.ID] {
		t.Fatalf("reply persistence=%d delivered=%v", len(replies.added), replies.delivered)
	}
}

func TestOperatorReplyToAnUnreachableReporterIsStillStored(t *testing.T) {
	// Anonymous report with no consented contact address: there is nowhere to
	// send it, but losing the reply entirely would be worse.
	item := ownedItem("ada")
	item.ProfileID = nil
	item.ProfileEmail = ""
	item.AllowContact = false

	admin := &identitykit.Profile{ID: "op-1", IsAdmin: true, AdminRole: "owner"}
	_, replies, mailer, mux := replyHandler(t, admin, item)

	if rec := postReply(mux, "/api/admin/feedback/ticket-1/reply", `{"body":"thanks for the report"}`); rec.Code != http.StatusCreated {
		t.Fatalf("got %d, want 201", rec.Code)
	}
	if len(mailer.sentTo) != 0 {
		t.Fatalf("mailed an unreachable reporter: %+v", mailer.sentTo)
	}
	if len(replies.added) != 1 {
		t.Fatal("the reply was dropped instead of stored")
	}
}

// A staff-filed task is answered in the console thread; its filer must not get
// a customer-style support reply email.
func TestOperatorReplyOnAnInternalTaskSendsNoCustomerEmail(t *testing.T) {
	item := ownedItem("op-2")
	item.IsInternal = true
	item.ProfileEmail = "colleague@linearbits.com"

	admin := &identitykit.Profile{ID: "op-1", IsAdmin: true, AdminRole: "owner"}
	_, replies, mailer, mux := replyHandler(t, admin, item)

	rec := postReply(mux, "/api/admin/feedback/ticket-1/reply", `{"body":"picked this up"}`)
	if rec.Code != http.StatusCreated {
		t.Fatalf("got %d, want 201: %s", rec.Code, rec.Body.String())
	}
	if len(mailer.sentTo) != 0 {
		t.Fatalf("an internal task's filer got a support reply email: %+v", mailer.sentTo)
	}
	if len(replies.added) != 1 || replies.delivered["reply-ticket-1"] {
		t.Fatalf("reply stored=%d delivered=%v, want stored and not marked sent", len(replies.added), replies.delivered)
	}
	var response Reply
	if err := json.NewDecoder(rec.Body).Decode(&response); err != nil {
		t.Fatal(err)
	}
	if response.EmailSent || response.EmailError != "" {
		t.Fatalf("delivery response=%+v, want no email attempt", response)
	}
}

func TestReplyRecipientPrefersConsentedContactAddress(t *testing.T) {
	item := ownedItem("ada")
	item.AllowContact = true
	item.ContactEmail = "work@example.com"
	if got := replyRecipient(item); got != "work@example.com" {
		t.Fatalf("recipient = %q, want the address the reporter chose", got)
	}

	// Consent withheld: the typed address must not be used.
	item.AllowContact = false
	if got := replyRecipient(item); got != "ada@example.com" {
		t.Fatalf("recipient = %q, want the account address when contact consent is absent", got)
	}

	anon := item
	anon.ProfileID = nil
	anon.ProfileEmail = ""
	if got := replyRecipient(anon); got != "" {
		t.Fatalf("recipient = %q, want no recipient for an anonymous non-consenting reporter", got)
	}
}

func TestEmptyReplyIsRejected(t *testing.T) {
	admin := &identitykit.Profile{ID: "op-1", IsAdmin: true, AdminRole: "owner"}
	_, replies, _, mux := replyHandler(t, admin, ownedItem("ada"))
	for _, body := range []string{`{"body":""}`, `{"body":"   \n "}`, `{}`} {
		if rec := postReply(mux, "/api/admin/feedback/ticket-1/reply", body); rec.Code != http.StatusBadRequest {
			t.Fatalf("body %q: got %d, want 400", body, rec.Code)
		}
	}
	if len(replies.added) != 0 {
		t.Fatal("an empty reply was stored")
	}
}

func TestMyTicketsCarryTheRedactedThread(t *testing.T) {
	h, replies, _, mux := replyHandler(t, &identitykit.Profile{ID: "ada"}, ownedItem("ada"))
	_ = h
	replies.threads["ticket-1"] = []Reply{{
		ID: "r1", FeedbackID: "ticket-1", AuthorRole: "operator", AuthorName: "Sam",
		Body: "we shipped a fix", EmailSent: true, EmailError: "smtp exploded",
	}}

	req := httptest.NewRequest(http.MethodGet, "/api/feedback/mine", nil)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("got %d, want 200", rec.Code)
	}
	if !strings.Contains(rec.Body.String(), "we shipped a fix") {
		t.Fatalf("thread missing from /mine: %s", rec.Body.String())
	}
	if strings.Contains(rec.Body.String(), "smtp exploded") {
		t.Fatalf("mail-provider failure leaked to the reporter: %s", rec.Body.String())
	}
}

func postReplyWithKey(mux *http.ServeMux, path, body, key string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(http.MethodPost, path, strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Idempotency-Key", key)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	return rec
}

// A double submit of one operator reply stored it twice and emailed the
// reporter twice. The second request with the same key returns the stored
// reply and sends nothing; the same key on a different message is refused.
func TestOperatorReplyWithTheSameKeyLandsOnce(t *testing.T) {
	operator := &identitykit.Profile{ID: "op", Email: "op@linearbits.com", IsAdmin: true, AdminRole: identitykit.RoleOwner}
	_, replies, mailer, mux := replyHandler(t, operator, ownedItem("ada"))
	first := postReplyWithKey(mux, "/api/admin/feedback/ticket-1/reply", `{"body":"try a hard refresh"}`, "reply-key-1")
	if first.Code != http.StatusCreated {
		t.Fatalf("first = %d %s", first.Code, first.Body.String())
	}
	again := postReplyWithKey(mux, "/api/admin/feedback/ticket-1/reply", `{"body":"try a hard refresh"}`, "reply-key-1")
	if again.Code != http.StatusOK {
		t.Fatalf("replay = %d %s, want 200", again.Code, again.Body.String())
	}
	if len(replies.added) != 1 || len(mailer.sentTo) != 1 {
		t.Fatalf("stored %d replies and sent %d emails, want 1 and 1", len(replies.added), len(mailer.sentTo))
	}
	if rec := postReplyWithKey(mux, "/api/admin/feedback/ticket-1/reply", `{"body":"something else"}`, "reply-key-1"); rec.Code != http.StatusConflict {
		t.Fatalf("reused key for a different reply = %d, want 409", rec.Code)
	}
	if rec := postReplyWithKey(mux, "/api/admin/feedback/ticket-1/reply", `{"body":"x"}`, "bad key with spaces"); rec.Code != http.StatusBadRequest {
		t.Fatalf("malformed key = %d, want 400", rec.Code)
	}
}

func TestReporterReplyWithTheSameKeyLandsOnce(t *testing.T) {
	item := ownedItem("ada")
	item.Status = "resolved"
	resolved := time.Unix(0, 0).UTC()
	item.ResolvedAt = &resolved
	_, replies, _, mux := replyHandler(t, &identitykit.Profile{ID: "ada"}, item)
	for i, want := range []int{http.StatusCreated, http.StatusOK} {
		rec := postReplyWithKey(mux, "/api/feedback/ticket-1/reply", `{"body":"still broken"}`, "reporter-key-1")
		if rec.Code != want {
			t.Fatalf("attempt %d = %d %s, want %d", i, rec.Code, rec.Body.String(), want)
		}
	}
	if len(replies.added) != 1 || len(replies.reopened) != 1 {
		t.Fatalf("stored %d replies, reopened %d times; want 1 and 1", len(replies.added), len(replies.reopened))
	}
}

type countingNotifier struct{ calls atomic.Int32 }

func (c *countingNotifier) Notify(context.Context, Item) error {
	c.calls.Add(1)
	return nil
}

// A signed-in loop on the reply endpoint stored a row and mailed the support
// inbox on every request. Replies are rationed per reporter and the inbox
// hears about a ticket once per window.
func TestReporterRepliesAreRationedAndInboxMailCoalesced(t *testing.T) {
	replies := newStubReplyStore()
	notifier := &countingNotifier{}
	h := NewHandler(&stubStore{item: ownedItem("ada")}, stubAuth{p: &identitykit.Profile{ID: "ada"}}, notifier, WithReplyStore(replies))
	now := time.Unix(1_700_000_000, 0)
	h.replyGuard.now = func() time.Time { return now }
	mux := http.NewServeMux()
	h.Register(mux)

	// A replayed key returns the stored reply and spends nothing.
	for range 2 {
		postReplyWithKey(mux, "/api/feedback/ticket-1/reply", `{"body":"retry me"}`, "same-key")
	}
	for i := 1; i < reporterRepliesPerWindow; i++ {
		if rec := postReply(mux, "/api/feedback/ticket-1/reply", `{"body":"again"}`); rec.Code != http.StatusCreated {
			t.Fatalf("reply %d = %d, want 201 inside the budget", i, rec.Code)
		}
	}
	rec := postReply(mux, "/api/feedback/ticket-1/reply", `{"body":"one too many"}`)
	if rec.Code != http.StatusTooManyRequests || rec.Header().Get("Retry-After") == "" {
		t.Fatalf("reply past the budget = %d (Retry-After %q), want 429 with Retry-After", rec.Code, rec.Header().Get("Retry-After"))
	}
	h.WaitNotifications()
	if len(replies.added) != reporterRepliesPerWindow {
		t.Fatalf("stored %d replies, want %d", len(replies.added), reporterRepliesPerWindow)
	}
	if got := notifier.calls.Load(); got != 1 {
		t.Fatalf("support inbox mailed %d times for one ticket, want 1", got)
	}

	now = now.Add(reporterReplyWindow)
	if rec := postReply(mux, "/api/feedback/ticket-1/reply", `{"body":"later"}`); rec.Code != http.StatusCreated {
		t.Fatalf("reply after the window = %d, want 201", rec.Code)
	}
	h.WaitNotifications()
	if got := notifier.calls.Load(); got != 2 {
		t.Fatalf("support inbox mailed %d times after the window, want 2", got)
	}
}

// An internal task's filer is staff; a follow-up on it is read in the console,
// so it does not mail the support inbox, as filing it did not.
func TestReporterReplyOnAnInternalTaskDoesNotMailTheInbox(t *testing.T) {
	item := ownedItem("ada")
	item.IsInternal = true
	notifier := &countingNotifier{}
	h := NewHandler(&stubStore{item: item}, stubAuth{p: &identitykit.Profile{ID: "ada"}}, notifier, WithReplyStore(newStubReplyStore()))
	mux := http.NewServeMux()
	h.Register(mux)
	if rec := postReply(mux, "/api/feedback/ticket-1/reply", `{"body":"done"}`); rec.Code != http.StatusCreated {
		t.Fatalf("reply = %d %s, want 201", rec.Code, rec.Body.String())
	}
	h.WaitNotifications()
	if got := notifier.calls.Load(); got != 0 {
		t.Fatalf("support inbox mailed %d times for an internal task, want 0", got)
	}
}
