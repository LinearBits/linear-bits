package notifications

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/domainevents"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/extcontract"
)

type stubAuth struct {
	p *identitykit.Profile
}

func (s stubAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return s.p, 0, ""
}

type memStore struct {
	mu    sync.Mutex
	items []Notification
	prefs []Preference
}

func (m *memStore) List(_ context.Context, profileID string, filter ListFilter) (ListResult, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	out := ListResult{Notifications: []Notification{}}
	for _, n := range m.items {
		if n.ProfileID != profileID {
			continue
		}
		if filter.SourceModule != "" && n.SourceModule != filter.SourceModule {
			continue
		}
		if !NotificationMatchesScope(n.SourceModule, filter.Scope) {
			continue
		}
		if !n.IsRead {
			out.UnreadCount++
		}
		if filter.UnreadOnly && n.IsRead {
			continue
		}
		out.Total++
		out.Notifications = append(out.Notifications, n)
	}
	return out, nil
}

func (m *memStore) CountUnread(ctx context.Context, profileID, sourceModule, scope string) (int, error) {
	res, err := m.List(ctx, profileID, ListFilter{SourceModule: sourceModule, Scope: scope})
	return res.UnreadCount, err
}

func (m *memStore) Create(_ context.Context, in CreateInput) (*Notification, bool, error) {
	n := Notification{
		ID:           "n-" + in.EntityID,
		ProfileID:    in.ProfileID,
		SourceModule: in.SourceModule,
		EventType:    in.EventType,
		Title:        in.Title,
		Message:      in.Message,
		ActionURL:    in.ActionURL,
		EntityType:   in.EntityType,
		EntityID:     in.EntityID,
		CreatedAt:    time.Now().UTC(),
	}
	m.mu.Lock()
	m.items = append(m.items, n)
	m.mu.Unlock()
	return &n, true, nil
}

func (m *memStore) MarkRead(_ context.Context, profileID, notificationID string) (bool, int, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	found := false
	unread := 0
	for i := range m.items {
		if m.items[i].ProfileID != profileID {
			continue
		}
		if m.items[i].ID == notificationID {
			m.items[i].IsRead = true
			found = true
		}
		if !m.items[i].IsRead {
			unread++
		}
	}
	return found, unread, nil
}

func (m *memStore) MarkAllRead(_ context.Context, profileID, sourceModule string) (int, int, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	updated := 0
	unread := 0
	for i := range m.items {
		if m.items[i].ProfileID != profileID {
			continue
		}
		if !m.items[i].IsRead && (sourceModule == "" || m.items[i].SourceModule == sourceModule) {
			m.items[i].IsRead = true
			updated++
		}
		if !m.items[i].IsRead {
			unread++
		}
	}
	return updated, unread, nil
}

func (m *memStore) ListPreferences(_ context.Context, _ string) ([]Preference, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	return slices.Clone(m.prefs), nil
}

func (m *memStore) UpsertPreferences(_ context.Context, _ string, prefs []Preference) ([]Preference, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	stored := slices.Clone(prefs)
	for i := range stored {
		stored[i].ID = "pref-1"
	}
	m.prefs = append(m.prefs, stored...)
	return stored, nil
}

func TestNotificationsHandlerAndSubscriber(t *testing.T) {
	const pid = "11111111-1111-4111-8111-111111111111"
	store := &memStore{}
	h := NewHandler(store, stubAuth{p: &identitykit.Profile{ID: pid}})
	mux := http.NewServeMux()
	h.Register(mux)

	bus := domainevents.New(domainevents.Options{})
	h.Subscribe(bus)
	domainevents.Publish(bus, domainevents.CourseCompleted, pid, domainevents.CourseCompletedPayload{CourseID: "graphs-101"})
	domainevents.Publish(bus, domainevents.TicketReplied, pid, domainevents.TicketRepliedPayload{TicketID: "t-1", CommentID: "c-1", AuthorRole: "operator"})
	bus.Close(time.Second)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/notifications", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("GET /api/notifications status = %d body=%s", rec.Code, rec.Body.String())
	}
	var list ListResult
	if err := json.Unmarshal(rec.Body.Bytes(), &list); err != nil {
		t.Fatal(err)
	}
	if list.UnreadCount != 2 || len(list.Notifications) != 2 {
		t.Fatalf("got unread=%d len=%d, want 2/2", list.UnreadCount, len(list.Notifications))
	}

	// Mark single read
	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/notifications/n-graphs-101/read", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("POST read status = %d body=%s", rec.Code, rec.Body.String())
	}

	// Mark all read
	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/notifications/read-all", bytes.NewBufferString(`{}`)))
	if rec.Code != http.StatusOK {
		t.Fatalf("POST read-all status = %d body=%s", rec.Code, rec.Body.String())
	}

	// Upsert preferences
	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPut, "/api/notifications/preferences",
		bytes.NewBufferString(`{"workspace":"all","event":"ticket.replied","channel":"in_app","cadence":"immediate","enabled":true}`)))
	if rec.Code != http.StatusOK {
		t.Fatalf("PUT preferences status = %d body=%s", rec.Code, rec.Body.String())
	}
}

func TestPreferenceBatchWithAnInvalidItemSavesNothing(t *testing.T) {
	for _, tt := range []struct {
		name string
		pref Preference
	}{
		{"workspace", Preference{Event: "ticket.replied", Workspace: "company"}},
		{"event", Preference{Event: " "}},
		{"long event", Preference{Event: strings.Repeat("x", 81)}},
		{"channel", Preference{Event: "ticket.replied", Channel: "fax"}},
		{"cadence", Preference{Event: "ticket.replied", Cadence: "monthly"}},
		{"timezone", Preference{Event: "ticket.replied", Timezone: "Not/AZone"}},
		{"long timezone", Preference{Event: "ticket.replied", Timezone: strings.Repeat("x", 65)}},
	} {
		t.Run(tt.name, func(t *testing.T) {
			store := &memStore{}
			h := NewHandler(store, stubAuth{p: &identitykit.Profile{ID: "11111111-1111-4111-8111-111111111111"}})
			mux := http.NewServeMux()
			h.Register(mux)
			body, err := json.Marshal(map[string][]Preference{"preferences": {
				{Event: "ticket.replied", Enabled: true}, tt.pref,
			}})
			if err != nil {
				t.Fatal(err)
			}
			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPut, "/api/notifications/preferences", bytes.NewReader(body)))
			if rec.Code != http.StatusBadRequest {
				t.Fatalf("status = %d body=%s", rec.Code, rec.Body.String())
			}
			if len(store.prefs) != 0 {
				t.Fatalf("a rejected batch saved %d preference(s)", len(store.prefs))
			}
		})
	}
}

func TestPreferenceBatchNormalizesBeforeSaving(t *testing.T) {
	store := &memStore{}
	h := NewHandler(store, stubAuth{p: &identitykit.Profile{ID: "11111111-1111-4111-8111-111111111111"}})
	mux := http.NewServeMux()
	h.Register(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPut, "/api/notifications/preferences", bytes.NewBufferString(
		`{"preferences":[{"event":" ticket.replied ","workspace":" ORGANIZATION ","channel":" EMAIL ","cadence":" DAILY ","timezone":" America/Chicago ","enabled":true},{"event":"course.completed","enabled":false}]}`)))
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d body=%s", rec.Code, rec.Body.String())
	}
	if len(store.prefs) != 2 || store.prefs[0].Event != "ticket.replied" || store.prefs[0].Channel != "email" ||
		store.prefs[0].Workspace != "organization" || store.prefs[0].Cadence != "daily" || store.prefs[0].Timezone != "America/Chicago" ||
		!store.prefs[0].Enabled || store.prefs[1].Enabled || store.prefs[1].Channel != "in_app" ||
		store.prefs[1].Workspace != "all" || store.prefs[1].Cadence != "immediate" || store.prefs[1].Timezone != "UTC" {
		t.Fatalf("saved = %+v", store.prefs)
	}
}

func TestDynamicNotificationSourcesAndNotify(t *testing.T) {
	store := &memStore{}
	h := NewHandler(store, stubAuth{p: &identitykit.Profile{ID: "11111111-1111-4111-8111-111111111111"}})
	h.RegisterSource(extcontract.NotificationSourceSpec{
		Module: "study-journal",
		Label:  "Study Journal",
		Events: []extcontract.NotificationEventSpec{
			{Event: "journal_reminder", Label: "Journal reminders", DefaultEnabled: true},
		},
	})
	if err := h.Notify(context.Background(), extcontract.NotificationInput{
		ProfileID:    "11111111-1111-4111-8111-111111111111",
		SourceModule: "study-journal",
		EventType:    "journal_reminder",
		Title:        "Write invariant",
	}); err != nil {
		t.Fatalf("Notify error = %v", err)
	}

	mux := http.NewServeMux()
	h.Register(mux)

	sourcesRec := httptest.NewRecorder()
	mux.ServeHTTP(sourcesRec, httptest.NewRequest(http.MethodGet, "/api/notifications/sources", nil))
	if sourcesRec.Code != http.StatusOK || !strings.Contains(sourcesRec.Body.String(), `"study-journal"`) {
		t.Fatalf("GET sources = %d %s", sourcesRec.Code, sourcesRec.Body.String())
	}

	listRec := httptest.NewRecorder()
	mux.ServeHTTP(listRec, httptest.NewRequest(http.MethodGet, "/api/notifications?source_module=study-journal", nil))
	if listRec.Code != http.StatusOK || !strings.Contains(listRec.Body.String(), `"Write invariant"`) {
		t.Fatalf("GET study-journal notifications = %d %s", listRec.Code, listRec.Body.String())
	}
}

func TestHandleListStrictModeScopeFiltering(t *testing.T) {
	uid := "11111111-1111-4111-8111-111111111111"
	now := time.Now().UTC()
	store := &memStore{
		items: []Notification{
			{ID: "n1", ProfileID: uid, SourceModule: "erp", Title: "Invoice paid", CreatedAt: now},
			{ID: "n2", ProfileID: uid, SourceModule: "billing", Title: "Plan renewed", CreatedAt: now},
			{ID: "n3", ProfileID: uid, SourceModule: "jobs", Title: "Interview invite", CreatedAt: now},
			{ID: "n4", ProfileID: uid, SourceModule: "learn", Title: "Roadmap unlocked", CreatedAt: now},
			{ID: "n5", ProfileID: uid, SourceModule: "bookings", Title: "Mock slot confirmed", CreatedAt: now},
		},
	}
	h := NewHandler(store, stubAuth{p: &identitykit.Profile{ID: uid}})
	mux := http.NewServeMux()
	h.Register(mux)

	for tcScope, tc := range map[string]struct {
		wantCount int
		wantTitle string
		banTitle  string
	}{
		"erp":   {wantCount: 2, wantTitle: "Invoice paid", banTitle: "Interview invite"},
		"jobs":  {wantCount: 1, wantTitle: "Interview invite", banTitle: "Roadmap unlocked"},
		"learn": {wantCount: 3, wantTitle: "Roadmap unlocked", banTitle: "Invoice paid"},
	} {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/notifications?scope="+tcScope, nil))
		if rec.Code != http.StatusOK {
			t.Fatalf("scope=%s status=%d body=%s", tcScope, rec.Code, rec.Body.String())
		}
		rawBody := rec.Body.String()
		var body ListResult
		if err := json.Unmarshal([]byte(rawBody), &body); err != nil {
			t.Fatal(err)
		}
		if body.UnreadCount != tc.wantCount || len(body.Notifications) != tc.wantCount {
			t.Fatalf("scope=%s got unread=%d items=%+v", tcScope, body.UnreadCount, body.Notifications)
		}
		if !strings.Contains(rawBody, tc.wantTitle) || strings.Contains(rawBody, tc.banTitle) {
			t.Fatalf("scope=%s unexpected payload %s", tcScope, rawBody)
		}
	}
}

func TestCountOnlyReturnsTheUnreadCountWithoutAPage(t *testing.T) {
	const uid = "11111111-1111-4111-8111-111111111111"
	store := &memStore{items: []Notification{
		{ID: "n1", ProfileID: uid, SourceModule: "erp"},
		{ID: "n2", ProfileID: uid, SourceModule: "jobs"},
		{ID: "n3", ProfileID: uid, SourceModule: "jobs", IsRead: true},
		{ID: "n4", ProfileID: "22222222-2222-4222-8222-222222222222", SourceModule: "jobs"},
	}}
	h := NewHandler(store, stubAuth{p: &identitykit.Profile{ID: uid}})
	mux := http.NewServeMux()
	h.Register(mux)
	for _, tc := range []struct {
		query string
		code  int
		body  string
	}{
		{"count_only=true", http.StatusOK, `{"unreadCount":2}`},
		{"count_only=1&scope=jobs", http.StatusOK, `{"unreadCount":1}`},
		{"count_only=true&source_module=learn", http.StatusOK, `{"unreadCount":0}`},
		{"count_only=true&scope=nope", http.StatusBadRequest, ""},
	} {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/notifications?"+tc.query, nil))
		if rec.Code != tc.code {
			t.Fatalf("%s status = %d body=%s", tc.query, rec.Code, rec.Body.String())
		}
		if tc.body != "" && strings.TrimSpace(rec.Body.String()) != tc.body {
			t.Fatalf("%s body = %s, want %s", tc.query, rec.Body.String(), tc.body)
		}
	}
}

type dedupeKeyStore struct {
	memStore
	keys []string
}

func (s *dedupeKeyStore) Create(ctx context.Context, in CreateInput) (*Notification, bool, error) {
	s.mu.Lock()
	s.keys = append(s.keys, in.DedupeKey)
	s.mu.Unlock()
	return s.memStore.Create(ctx, in)
}

// The booking outbox announces a change again when settling its effect failed.
// Keyed on the publish time, the second announcement was a second notification.
func TestARedeliveredBookingChangeKeepsItsDedupeKey(t *testing.T) {
	store := &dedupeKeyStore{}
	bus := domainevents.New(domainevents.Options{Workers: 1})
	NewHandler(store, stubAuth{}).Subscribe(bus)
	for i, changeID := range []string{"calendly-1", "calendly-1", "calendly-2"} {
		if i > 0 {
			time.Sleep(1100 * time.Millisecond)
		}
		domainevents.Publish(bus, domainevents.BookingChanged, "p1",
			domainevents.BookingChangedPayload{BookingID: "b1", Action: "rescheduled", ChangeID: changeID})
	}
	bus.Close(time.Second)
	if len(store.keys) != 3 || store.keys[0] != store.keys[1] || store.keys[0] == store.keys[2] {
		t.Fatalf("keys = %q; want the redelivery to match the first and the next change to differ", store.keys)
	}
}

func TestHandleListRejectsOutOfRangeOffset(t *testing.T) {
	const uid = "11111111-1111-4111-8111-111111111111"
	h := NewHandler(&memStore{}, stubAuth{p: &identitykit.Profile{ID: uid}})
	mux := http.NewServeMux()
	h.Register(mux)

	for _, tc := range []struct {
		query string
		want  int
	}{
		{"offset=0", http.StatusOK},
		{"offset=10000", http.StatusOK},
		{"offset=10001", http.StatusBadRequest},
		{"offset=-1", http.StatusBadRequest},
		{"offset=abc", http.StatusBadRequest},
	} {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/notifications?"+tc.query, nil))
		if rec.Code != tc.want {
			t.Fatalf("%s status = %d body=%s, want %d", tc.query, rec.Code, rec.Body.String(), tc.want)
		}
	}
}
