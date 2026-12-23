package admin

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func validReferralProgram() referralProgram {
	p := defaultReferralProgram()
	p.Milestones = []referralMilestone{{3, "two_week"}, {10, "month"}}
	return p
}

func TestReferralProgramValidation(t *testing.T) {
	t.Parallel()
	if err := validateReferralProgram(validReferralProgram()); err != nil {
		t.Fatalf("default program rejected: %v", err)
	}
	if err := validateReferralProgram(defaultReferralProgram()); err != nil {
		t.Fatalf("migration 291 fallback rejected: %v", err)
	}
	for name, mutate := range map[string]func(*referralProgram){
		"unknown referee reward":    func(p *referralProgram) { p.RefereeReward = "day" },
		"unknown referrer reward":   func(p *referralProgram) { p.ReferrerReward = "" },
		"negative cap":              func(p *referralProgram) { p.RewardCap = -1 },
		"cap above 1000":            func(p *referralProgram) { p.RewardCap = 1001 },
		"zero-day window":           func(p *referralProgram) { p.RewardWindowDays = 0 },
		"window above ten years":    func(p *referralProgram) { p.RewardWindowDays = 3651 },
		"share message too long":    func(p *referralProgram) { p.ShareMessage = strings.Repeat("é", 281) },
		"milestone below one":       func(p *referralProgram) { p.Milestones = []referralMilestone{{0, "week"}} },
		"milestone above 1000":      func(p *referralProgram) { p.Milestones = []referralMilestone{{1001, "week"}} },
		"milestone bad reward":      func(p *referralProgram) { p.Milestones = []referralMilestone{{3, "decade"}} },
		"milestones not increasing": func(p *referralProgram) { p.Milestones = []referralMilestone{{5, "week"}, {5, "month"}} },
		"milestones descending":     func(p *referralProgram) { p.Milestones = []referralMilestone{{10, "week"}, {3, "month"}} },
		"seven milestones": func(p *referralProgram) {
			p.Milestones = nil
			for i := 1; i <= 7; i++ {
				p.Milestones = append(p.Milestones, referralMilestone{i, "week"})
			}
		},
	} {
		p := validReferralProgram()
		mutate(&p)
		if err := validateReferralProgram(p); err == nil {
			t.Errorf("%s: accepted %+v", name, p)
		}
	}
	edge := validReferralProgram()
	edge.RewardCap, edge.RewardWindowDays = 0, 3650
	edge.ShareMessage = strings.Repeat("é", 280)
	edge.Milestones = []referralMilestone{{1, "week"}, {2, "two_week"}, {3, "month"}, {4, "year"}, {5, "week"}, {1000, "year"}}
	if err := validateReferralProgram(edge); err != nil {
		t.Fatalf("boundary values rejected: %v", err)
	}
}

func TestReferralSettingsInputNeedsAReasonAndKeepsOmittedFields(t *testing.T) {
	t.Parallel()
	current := validReferralProgram()
	if _, _, err := (referralSettingsInput{}).apply(current); err == nil {
		t.Fatal("an update without a reason was accepted")
	}
	if _, _, err := (referralSettingsInput{Reason: strings.Repeat("x", 501)}).apply(current); err == nil {
		t.Fatal("a 501-character reason was accepted")
	}
	off, monthly := false, " Month "
	next, reason, err := referralSettingsInput{
		Enabled: &off, ReferrerReward: &monthly, Reason: "  pause for the audit ",
	}.apply(current)
	if err != nil {
		t.Fatal(err)
	}
	if reason != "pause for the audit" || next.Enabled || next.ReferrerReward != "month" {
		t.Fatalf("applied = %+v (reason %q)", next, reason)
	}
	if next.RefereeReward != current.RefereeReward || next.RewardCap != current.RewardCap ||
		!reflect.DeepEqual(next.Milestones, current.Milestones) || next.ShareMessage != current.ShareMessage {
		t.Fatalf("omitted fields changed: %+v", next)
	}
	cleared := []referralMilestone{}
	next, _, err = referralSettingsInput{Milestones: &cleared, Reason: "no bonuses"}.apply(current)
	if err != nil || len(next.Milestones) != 0 {
		t.Fatalf("an explicit empty list must clear milestones: %+v %v", next.Milestones, err)
	}
	bad := 2000
	if _, _, err := (referralSettingsInput{RewardCap: &bad, Reason: "x"}).apply(current); err == nil {
		t.Fatal("an out-of-range cap was accepted through the input")
	}
}

func TestReferralMilestonesDue(t *testing.T) {
	t.Parallel()
	milestones := []referralMilestone{{3, "two_week"}, {10, "month"}, {25, "year"}}
	for _, tc := range []struct {
		rewarded int
		awarded  map[int]bool
		want     []int
	}{
		{0, nil, nil},
		{2, nil, nil},
		{3, nil, []int{3}},
		{3, map[int]bool{3: true}, nil},
		{9, map[int]bool{3: true}, nil},
		{10, map[int]bool{3: true}, []int{10}},
		// A milestone added after the member passed it is still owed, once.
		{12, nil, []int{3, 10}},
		{30, map[int]bool{10: true}, []int{3, 25}},
	} {
		var got []int
		for _, m := range referralMilestonesDue(milestones, tc.rewarded, tc.awarded) {
			got = append(got, m.Referrals)
		}
		if !reflect.DeepEqual(got, tc.want) {
			t.Errorf("rewarded=%d awarded=%v: due %v, want %v", tc.rewarded, tc.awarded, got, tc.want)
		}
	}
}

func TestParseReferralMilestonesDropsWhatItCannotPay(t *testing.T) {
	t.Parallel()
	got := parseReferralMilestones([]byte(
		`[{"referrals":10,"reward":"MONTH"},{"referrals":3,"reward":"two_week"},{"referrals":3,"reward":"year"},` +
			`{"referrals":0,"reward":"week"},{"referrals":5,"reward":"decade"},{"referrals":2000,"reward":"week"}]`))
	want := []referralMilestone{{3, "two_week"}, {10, "month"}}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("parsed %+v, want %+v", got, want)
	}
	for _, raw := range []string{"", "null", "{}", "not json"} {
		if got := parseReferralMilestones([]byte(raw)); got == nil || len(got) != 0 {
			t.Errorf("parse(%q) = %#v, want an empty list", raw, got)
		}
	}
	p := referralProgram{RefereeReward: "bogus", ReferrerReward: "two_week", RewardCap: 5000, RewardWindowDays: 0}.sanitized()
	if p.RefereeReward != "week" || p.ReferrerReward != "two_week" || p.RewardCap != 1000 ||
		p.RewardWindowDays != 90 || p.Milestones == nil {
		t.Fatalf("sanitized = %+v", p)
	}
}

func TestReferralVisitorHashDedupesPerVisitorPerUTCDay(t *testing.T) {
	t.Parallel()
	salt := []byte("server-salt")
	morning := time.Date(2026, 10, 29, 0, 30, 0, 0, time.UTC)
	evening := time.Date(2026, 10, 29, 23, 59, 0, 0, time.UTC)
	// 01:00 in UTC+2 is still 23:00 on the 28th in UTC: the day is UTC's.
	sameUTCDay := time.Date(2026, 10, 30, 1, 0, 0, 0, time.FixedZone("EET", 2*3600))
	base := referralVisitorHash(salt, "203.0.113.7", "Mozilla/5.0", morning)
	if len(base) != 64 || strings.Trim(base, "0123456789abcdef") != "" {
		t.Fatalf("hash %q is not 64 hex characters", base)
	}
	if got := referralVisitorHash(salt, "203.0.113.7", "Mozilla/5.0", evening); got != base {
		t.Fatal("the same browser on the same UTC day must hash the same")
	}
	if got := referralVisitorHash(salt, "203.0.113.7", "Mozilla/5.0", sameUTCDay); got != base {
		t.Fatal("a local time on the same UTC day must hash the same")
	}
	for name, got := range map[string]string{
		"next day":   referralVisitorHash(salt, "203.0.113.7", "Mozilla/5.0", morning.Add(24*time.Hour)),
		"other ip":   referralVisitorHash(salt, "203.0.113.8", "Mozilla/5.0", morning),
		"other ua":   referralVisitorHash(salt, "203.0.113.7", "Mozilla/6.0", morning),
		"other salt": referralVisitorHash([]byte("rotated"), "203.0.113.7", "Mozilla/5.0", morning),
		// The separator keeps "ip + ua" from sliding across the boundary.
		"shifted": referralVisitorHash(salt, "203.0.113.7M", "ozilla/5.0", morning),
	} {
		if got == base {
			t.Errorf("%s produced the same visitor hash", name)
		}
	}
	if strings.Contains(base, "203") {
		t.Fatal("the hash must not carry the address")
	}
}

func TestReferralVisitSaltComesFromAServerSecret(t *testing.T) {
	t.Parallel()
	env := func(values map[string]string) func(string) string {
		return func(k string) string { return values[k] }
	}
	if got := deriveReferralVisitSalt(env(nil)); got != nil {
		t.Fatalf("no secrets should derive no salt, got %x", got)
	}
	a := deriveReferralVisitSalt(env(map[string]string{"RUNNER_SESSION_SECRET": "runner"}))
	b := deriveReferralVisitSalt(env(map[string]string{"OAUTH_STATE_SECRET": "oauth", "RUNNER_SESSION_SECRET": "runner"}))
	if len(a) != 32 || len(b) != 32 || string(a) == string(b) {
		t.Fatalf("salts a=%x b=%x: want distinct 32-byte keys, OAUTH_STATE_SECRET preferred", a, b)
	}
	if string(a) == "runner" || strings.Contains(string(b), "oauth") {
		t.Fatal("the salt must be derived, not the secret itself")
	}
	if got := deriveReferralVisitSalt(env(map[string]string{"GOOGLE_CLIENT_SECRET": "provider"})); got != nil {
		t.Fatal("a provider client secret must never be reused")
	}
}

func TestReferralVisitSaltStaysTheSameAcrossVisits(t *testing.T) {
	for _, name := range []string{"OAUTH_STATE_SECRET", "RUNNER_SESSION_SECRET", "HOCUSPOCUS_AUTH_SECRET"} {
		t.Setenv(name, "")
	}
	h := &Handler{}
	a, b := h.referralVisitSalt(), h.referralVisitSalt()
	if len(a) != 32 || string(a) != string(b) {
		t.Fatalf("salts a=%x b=%x: want one 32-byte key, or a repeat visit counts twice", a, b)
	}
	t.Setenv("OAUTH_STATE_SECRET", "oauth")
	a, b = (&Handler{}).referralVisitSalt(), (&Handler{}).referralVisitSalt()
	if string(a) != string(b) {
		t.Fatalf("salts a=%x b=%x: want replicas with one secret to agree", a, b)
	}
}

func TestNormalizeReferralLandingPath(t *testing.T) {
	t.Parallel()
	for raw, want := range map[string]string{
		"/start":                       "/start",
		" /start?ref=ABCD2345#room":    "/start",
		"/pricing#plans":               "/pricing",
		"https://evil.example/x":       "",
		"//evil.example/x":             "",
		"start":                        "",
		"/a\nb":                        "",
		"":                             "",
		"/" + strings.Repeat("a", 300): "/" + strings.Repeat("a", 199),
	} {
		if got := normalizeReferralLandingPath(raw); got != want {
			t.Errorf("normalize(%q) = %q, want %q", raw, got, want)
		}
	}
}

func TestReferralClaimFlags(t *testing.T) {
	t.Parallel()
	for _, tc := range []struct {
		claimant, referrer string
		burst              int
		want               []string
	}{
		{"ada@acme.io", "bob@ACME.io", 1, []string{"same_domain"}},
		{"ada@gmail.com", "bob@gmail.com", 1, []string{}},
		{"ada@acme.io", "bob@other.io", 4, []string{}},
		{"ada@acme.io", "bob@other.io", 5, []string{"burst"}},
		{"ada@acme.io", "bob@acme.io", 9, []string{"same_domain", "burst"}},
		{"", "", 0, []string{}},
		{"not-an-address", "also-not", 0, []string{}},
	} {
		got := referralClaimFlags(tc.claimant, tc.referrer, tc.burst)
		if got == nil || !reflect.DeepEqual(got, tc.want) {
			t.Errorf("flags(%q, %q, %d) = %#v, want %#v", tc.claimant, tc.referrer, tc.burst, got, tc.want)
		}
	}
}

func TestReferralClaimStatusAndFriendLabel(t *testing.T) {
	t.Parallel()
	now := time.Now()
	if referralClaimStatus(nil, nil) != "joined" || referralClaimStatus(&now, nil) != "activated" ||
		referralClaimStatus(&now, &now) != "revoked" || referralClaimStatus(nil, &now) != "revoked" {
		t.Fatal("claim status mapping drifted")
	}
	if got := referralFriendLabel("ada.lovelace@example.com"); got != "ad***@example.com" {
		t.Fatalf("friend label = %q", got)
	}
	if got := referralFriendLabel(""); got != "a friend" {
		t.Fatalf("an erased claimant should read %q, got %q", "a friend", got)
	}
}

// The profile card reads these keys; every field 291 shipped stays.
func TestReferralMeJSONShape(t *testing.T) {
	t.Parallel()
	awarded := time.Date(2026, 10, 1, 12, 0, 0, 0, time.UTC)
	until := "2026-11-01T00:00:00Z"
	rewarded := "2026-10-02T00:00:00Z"
	status := referralStatus{
		Code: "ABCD2345", SharePath: "/start?ref=ABCD2345#room", Invited: 4, Rewarded: 3,
		RewardsRemaining: 7, RewardCap: 10, RewardWindowDays: 90, ClaimedUntil: &until,
		Visits: 12, Pending: 1,
		Program: referralProgramViewFor(validReferralProgram(), 3, map[int]time.Time{3: awarded}),
		History: []referralHistoryRow{{ID: "c1", Friend: "ad***@example.com", Status: "activated",
			JoinedAt: "2026-10-01T00:00:00Z", RewardedAt: &rewarded}},
	}
	raw, err := json.Marshal(status)
	if err != nil {
		t.Fatal(err)
	}
	var got map[string]any
	if err := json.Unmarshal(raw, &got); err != nil {
		t.Fatal(err)
	}
	for _, key := range []string{
		"code", "share_path", "invited", "rewarded", "rewards_remaining", "reward_cap",
		"reward_window_days", "claimed_until", "code_disabled", "visits", "pending", "program", "history",
	} {
		if _, ok := got[key]; !ok {
			t.Errorf("/api/referrals/me lost %q: %s", key, raw)
		}
	}
	program := got["program"].(map[string]any)
	for _, key := range []string{"enabled", "referee_reward_label", "referrer_reward_label", "share_message", "milestones"} {
		if _, ok := program[key]; !ok {
			t.Errorf("program lost %q", key)
		}
	}
	if program["referee_reward_label"] != "a free week" {
		t.Errorf("referee label = %v", program["referee_reward_label"])
	}
	milestones := program["milestones"].([]any)
	first, second := milestones[0].(map[string]any), milestones[1].(map[string]any)
	if first["referrals"] != float64(3) || first["reward_label"] != "two free weeks" || first["reached"] != true ||
		first["awarded_at"] != "2026-10-01T12:00:00Z" {
		t.Errorf("first milestone = %v", first)
	}
	if second["reached"] != false || second["awarded_at"] != nil {
		t.Errorf("an unreached milestone = %v", second)
	}
	if _, ok := second["awarded_at"]; !ok {
		t.Error("awarded_at must be present (null) on an unawarded milestone")
	}
	row := got["history"].([]any)[0].(map[string]any)
	for _, key := range []string{"id", "friend", "status", "joined_at", "rewarded_at"} {
		if _, ok := row[key]; !ok {
			t.Errorf("history row lost %q", key)
		}
	}
	// A fresh member: empty lists, never null.
	empty, _ := json.Marshal(referralStatus{History: []referralHistoryRow{},
		Program: referralProgramViewFor(defaultReferralProgram(), 0, nil)})
	if !strings.Contains(string(empty), `"history":[]`) || !strings.Contains(string(empty), `"milestones":[]`) {
		t.Errorf("empty lists must serialise as []: %s", empty)
	}
}

func TestReferralOverviewWindowAndSeries(t *testing.T) {
	t.Parallel()
	for raw, want := range map[string]int{"": 30, "7": 7, " 365 ": 365, "90": 90} {
		if got, err := parseReferralOverviewDays(raw); err != nil || got != want {
			t.Errorf("days %q = %d (%v), want %d", raw, got, err, want)
		}
	}
	for _, raw := range []string{"6", "366", "abc", "30.5", "-30"} {
		if _, err := parseReferralOverviewDays(raw); err == nil {
			t.Errorf("days %q was accepted", raw)
		}
	}
	now := time.Date(2026, 10, 29, 23, 0, 0, 0, time.FixedZone("PDT", -7*3600)) // 06:00 on the 30th, UTC
	start := referralWindowStart(now, 7)
	if want := time.Date(2026, 10, 24, 0, 0, 0, 0, time.UTC); !start.Equal(want) {
		t.Fatalf("window start = %s, want %s", start, want)
	}
	series := zeroFilledReferralSeries(start, 7, map[string]*referralSeriesPoint{
		"2026-10-25": {Date: "2026-10-25", Visits: 4, Claims: 1},
		"2026-10-30": {Date: "2026-10-30", Rewards: 2},
		"2026-09-01": {Date: "2026-09-01", Visits: 99}, // outside the window: ignored
	})
	if len(series) != 7 || series[0].Date != "2026-10-24" || series[6].Date != "2026-10-30" {
		t.Fatalf("series = %+v", series)
	}
	if series[0].Visits != 0 || series[1].Visits != 4 || series[1].Claims != 1 || series[6].Rewards != 2 {
		t.Fatalf("series values = %+v", series)
	}
}

func TestReferralClaimFilter(t *testing.T) {
	t.Parallel()
	where, args, err := buildReferralClaimFilter("ada_", "Activated")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(where, "x.claimant_email ilike $1") || !strings.Contains(where, "x.code ilike $1") ||
		!strings.Contains(where, "x.status = $2") {
		t.Fatalf("where = %s", where)
	}
	if !reflect.DeepEqual(args, []any{`%ada\_%`, "activated"}) {
		t.Fatalf("args = %#v", args)
	}
	if where, args, err := buildReferralClaimFilter("", "all"); err != nil || where != "true" || len(args) != 0 {
		t.Fatalf("unfiltered = %q %v %v", where, args, err)
	}
	if _, _, err := buildReferralClaimFilter("", "expired"); err == nil {
		t.Fatal("an unknown status was accepted")
	}
	if _, _, err := buildReferralClaimFilter(strings.Repeat("a", 201), ""); err == nil {
		t.Fatal("an over-long query was accepted")
	}
}

var growthReferralRoutes = []struct{ method, path, body string }{
	{http.MethodGet, "/api/admin/growth/referrals/overview?days=30", ""},
	{http.MethodGet, "/api/admin/growth/referrals?status=pending", ""},
	{http.MethodGet, "/api/admin/growth/referrals/settings", ""},
	{http.MethodPut, "/api/admin/growth/referrals/settings", `{"enabled":false,"reason":"probe"}`},
	{http.MethodPost, "/api/admin/growth/referrals/codes/ABCD2345/disable", `{"reason":"probe"}`},
	{http.MethodPost, "/api/admin/growth/referrals/codes/ABCD2345/enable", ``},
}

func serveGrowthReferral(mux *http.ServeMux, method, path, body string) *httptest.ResponseRecorder {
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(method, path, strings.NewReader(body)))
	return rec
}

// Reads and writes alike are the owner's: the claims list is a ledger of free
// access and the settings decide how much Pro the product gives away.
func TestGrowthReferralRoutesAreOwnerOnly(t *testing.T) {
	t.Parallel()
	refused := map[string]*http.ServeMux{
		"admin with every grant": accessMux(identitykit.RoleAdmin, "staff@linearbits.com", grantEveryModule(identitykit.GrantManage)),
		"support":                accessMux(identitykit.RoleSupport, "support@linearbits.com"),
		"editor":                 accessMux(identitykit.RoleEditor, "editor@linearbits.com"),
		"member":                 accessMux("", "member@example.com"),
	}
	for who, mux := range refused {
		for _, route := range growthReferralRoutes {
			rec := serveGrowthReferral(mux, route.method, route.path, route.body)
			if rec.Code != http.StatusForbidden && rec.Code != http.StatusUnauthorized {
				t.Errorf("%s: %s %s = %d, want 403", who, route.method, route.path, rec.Code)
			}
		}
	}
	owner := accessMux(identitykit.RoleOwner, "owner@linearbits.com")
	for _, route := range growthReferralRoutes {
		// No database behind the mux: the owner clears the gate and is told so.
		if rec := serveGrowthReferral(owner, route.method, route.path, route.body); rec.Code != http.StatusInternalServerError {
			t.Errorf("owner: %s %s = %d, want 500 past the gate; body=%s", route.method, route.path, rec.Code, rec.Body.String())
		}
	}
	unauthenticated := http.NewServeMux()
	NewHandler(closedTestDB(), nil, nil, nil, nil).Register(unauthenticated)
	for _, route := range growthReferralRoutes {
		if rec := serveGrowthReferral(unauthenticated, route.method, route.path, route.body); rec.Code != http.StatusUnauthorized {
			t.Errorf("signed out: %s %s = %d, want 401", route.method, route.path, rec.Code)
		}
	}
}

// Input is checked before the database, so a bad request is a 400 everywhere.
func TestGrowthReferralRoutesValidateBeforeTheDatabase(t *testing.T) {
	t.Parallel()
	owner := accessMux(identitykit.RoleOwner, "owner@linearbits.com")
	for _, tc := range []struct{ method, path, body string }{
		{http.MethodGet, "/api/admin/growth/referrals/overview?days=3", ""},
		{http.MethodGet, "/api/admin/growth/referrals?status=lapsed", ""},
		{http.MethodPut, "/api/admin/growth/referrals/settings", `{"enabled":false}`},
		{http.MethodPut, "/api/admin/growth/referrals/settings", `{`},
		{http.MethodPost, "/api/admin/growth/referrals/codes/ABCD2345/disable", `{}`},
		{http.MethodPost, "/api/admin/growth/referrals/codes/NOT-A-CODE/disable", `{"reason":"x"}`},
		{http.MethodPost, "/api/admin/growth/referrals/codes/abc/enable", ``},
	} {
		if rec := serveGrowthReferral(owner, tc.method, tc.path, tc.body); rec.Code != http.StatusBadRequest {
			t.Errorf("%s %s %s = %d, want 400; body=%s", tc.method, tc.path, tc.body, rec.Code, rec.Body.String())
		}
	}
}

// The visit beacon is public and silent: no session needed, and a well-formed
// code is answered the same whether or not it exists.
func TestReferralVisitIsPublicAndSilent(t *testing.T) {
	t.Parallel()
	mux := http.NewServeMux()
	NewHandler(closedTestDB(), nil, nil, nil, nil).Register(mux)
	for _, tc := range []struct {
		body string
		want int
	}{
		{`{"code":"abcd2345","path":"/start"}`, http.StatusNoContent},
		{`{"code":"ZZZZ9999"}`, http.StatusNoContent},
		{`{"code":"ABC"}`, http.StatusBadRequest},
		{`{`, http.StatusBadRequest},
	} {
		rec := serveGrowthReferral(mux, http.MethodPost, "/api/referrals/visit", tc.body)
		if rec.Code != tc.want {
			t.Errorf("visit %s = %d, want %d; body=%s", tc.body, rec.Code, tc.want, rec.Body.String())
		}
	}
}
