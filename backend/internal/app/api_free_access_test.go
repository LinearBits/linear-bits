//go:build integration

package app

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type catalogWireItem struct {
	ID         string          `json:"id"`
	Kind       string          `json:"kind"`
	Difficulty string          `json:"difficulty"`
	Locked     bool            `json:"locked"`
	Unlock     json.RawMessage `json:"unlock"`
	AccessTier string          `json:"accessTier"`
	CourseID   string          `json:"courseId"`
}

type catalogWireCourse struct {
	Topics []struct {
		Items []catalogWireItem `json:"items"`
	} `json:"topics"`
}

func getBody(t *testing.T, url string) []byte {
	t.Helper()
	res, err := http.Get(url)
	if err != nil {
		t.Fatalf("GET %s: %v", url, err)
	}
	defer res.Body.Close()
	body, err := io.ReadAll(res.Body)
	if err != nil {
		t.Fatal(err)
	}
	if res.StatusCode != http.StatusOK {
		t.Fatalf("GET %s = %d: %s", url, res.StatusCode, body)
	}
	return body
}

func catalogItems(t *testing.T, body []byte) map[string]catalogWireItem {
	t.Helper()
	var courses []catalogWireCourse
	if err := json.Unmarshal(body, &courses); err != nil {
		t.Fatal(err)
	}
	out := map[string]catalogWireItem{}
	for _, course := range courses {
		for _, topic := range course.Topics {
			for _, item := range topic.Items {
				out[item.ID] = item
			}
		}
	}
	return out
}

// The migrated guest catalog opens Easy problems (including every Free
// Practice Plan step) and non-problem items while gating Medium/Hard behind Pro,
// and the compact index preserves those access decisions.
func TestPublicFreeSetAndIndexCatalogAgainstSeededContent(t *testing.T) {
	url := strings.TrimSpace(os.Getenv("TEST_DATABASE_URL"))
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set; use an explicit disposable database")
	}
	t.Setenv("DATABASE_URL", url)
	t.Setenv("RUN_MIGRATIONS", "true")
	t.Setenv("RUN_CONTENT_SEED", "true")
	t.Setenv("PLATFORM_ADMIN_EMAIL", identitykit.PlatformAdminEmail)

	svc, err := Open(context.Background(), config.Load())
	if err != nil {
		t.Fatalf("open: %v", err)
	}
	defer svc.Close()
	mux := http.NewServeMux()
	svc.Register(mux)
	ts := httptest.NewServer(svc.SessionMiddleware(mux))
	defer ts.Close()

	var site struct {
		FreeAccess struct {
			Enabled         bool     `json:"enabled"`
			ItemIDs         []string `json:"itemIds"`
			GuestTasteCount int      `json:"guestTasteCount"`
		} `json:"freeAccess"`
	}
	if err := json.Unmarshal(getBody(t, ts.URL+"/api/config/site"), &site); err != nil {
		t.Fatal(err)
	}
	full := getBody(t, ts.URL+"/api/content/catalog")
	items := catalogItems(t, full)

	plan := database.CanonicalFreePracticeItemIDs()
	if !slices.Equal(site.FreeAccess.ItemIDs, plan) {
		t.Fatalf("public free set = %v; want %v", site.FreeAccess.ItemIDs, plan)
	}
	if site.FreeAccess.GuestTasteCount != database.CanonicalFreePracticeGuestTasteCount {
		t.Fatalf("guest starter window = %d", site.FreeAccess.GuestTasteCount)
	}
	for _, id := range plan {
		item, ok := items[id]
		if !ok || item.Locked || item.AccessTier != "free" {
			t.Fatalf("the anonymous catalog does not open %s: %+v", id, item)
		}
	}
	var sawEasy, sawSignIn int
	for id, item := range items {
		if item.Kind == "problem" {
			if strings.EqualFold(item.Difficulty, "Easy") {
				sawEasy++
				if item.Locked || item.AccessTier != "free" {
					t.Fatalf("Easy problem %s remains locked: %+v", id, item)
				}
			} else {
				if slices.Contains(plan, id) {
					continue
				}
				sawSignIn++
				if !item.Locked || item.AccessTier != "free" || !strings.Contains(string(item.Unlock), `"requires_auth":true`) {
					t.Fatalf("non-Easy problem %s (%s) must ask a guest to sign in, not to buy: locked=%v tier=%s unlock=%s", id, item.Difficulty, item.Locked, item.AccessTier, item.Unlock)
				}
			}
		} else if item.Locked || (item.AccessTier != "" && item.AccessTier != "free") {
			t.Fatalf("non-problem item %s (%s) must remain free: %+v", id, item.Kind, item)
		}
	}
	if sawEasy == 0 || sawSignIn == 0 {
		t.Fatalf("unexpected problem split: sawEasy=%d sawSignIn=%d", sawEasy, sawSignIn)
	}
	var representative struct {
		Locked       bool              `json:"locked"`
		Solutions    []json.RawMessage `json:"solutions"`
		SolutionMeta []struct {
			Language    string `json:"language"`
			StarterCode string `json:"starterCode"`
		} `json:"solutionMeta"`
	}
	if err := json.Unmarshal(getBody(t, ts.URL+"/api/content/problems/prep-arrays-two-sum"), &representative); err != nil {
		t.Fatal(err)
	}
	var languages []string
	for _, solution := range representative.SolutionMeta {
		languages = append(languages, solution.Language)
	}
	if representative.Locked || len(representative.Solutions) == 0 || !slices.Contains(languages, "python") || slices.Contains(languages, "go") {
		t.Fatalf("guest Two Sum must carry its Python solutions only: locked=%v solutions=%d languages=%v", representative.Locked, len(representative.Solutions), languages)
	}
	var representativeSolutions struct {
		Locked    bool `json:"locked"`
		Solutions []struct {
			Language string `json:"language"`
			Code     string `json:"code"`
		} `json:"solutions"`
	}
	if err := json.Unmarshal(getBody(t, ts.URL+"/api/content/problems/prep-arrays-two-sum/solutions"), &representativeSolutions); err != nil {
		t.Fatal(err)
	}
	if representativeSolutions.Locked || len(representativeSolutions.Solutions) == 0 {
		t.Fatalf("guest Two Sum /solutions should return unlocked solutions, got %+v", representativeSolutions)
	}
	if doodles := getBody(t, ts.URL+"/api/content/problems/prep-arrays-two-sum/doodles"); !json.Valid(doodles) {
		t.Fatal("guest Two Sum Doodles payload is invalid")
	}

	var proPreview struct {
		Locked    bool              `json:"locked"`
		Title     string            `json:"title"`
		Summary   string            `json:"summary"`
		Solutions []json.RawMessage `json:"solutions"`
	}
	if err := json.Unmarshal(getBody(t, ts.URL+"/api/content/problems/course-schedule"), &proPreview); err != nil {
		t.Fatal(err)
	}
	if !proPreview.Locked || len(proPreview.Solutions) != 0 || strings.TrimSpace(proPreview.Title) == "" || strings.TrimSpace(proPreview.Summary) == "" {
		t.Fatalf("guest Course Schedule preview = locked:%v solutions:%d title:%q summary:%q", proPreview.Locked, len(proPreview.Solutions), proPreview.Title, proPreview.Summary)
	}

	index := getBody(t, ts.URL+"/api/content/catalog?view=index")
	if len(index) >= len(full) {
		t.Fatalf("index catalog %d bytes, full %d", len(index), len(full))
	}
	indexItems := catalogItems(t, index)
	if len(indexItems) != len(items) {
		t.Fatalf("index lists %d items, full %d", len(indexItems), len(items))
	}
	for id, item := range items {
		got := indexItems[id]
		if got.Locked != item.Locked || got.AccessTier != item.AccessTier || string(got.Unlock) != string(item.Unlock) {
			t.Fatalf("%s gated differently in the index: %+v vs %+v", id, got, item)
		}
		if got.CourseID != "" {
			t.Fatalf("%s index item still carries courseId", id)
		}
	}
	t.Logf("catalog bytes: full %d, index %d", len(full), len(index))

	// Every stop of the curated 25-stop Memory Gallery tour is open with its room.
	var tour struct {
		Items []struct {
			ItemID     string `json:"itemId"`
			Difficulty string `json:"difficulty"`
			Locked     bool   `json:"locked"`
			Room       struct {
				ImageURL string `json:"imageUrl"`
				Caption  string `json:"caption"`
				Cue      string `json:"cue"`
			} `json:"room"`
		} `json:"items"`
	}
	if err := json.Unmarshal(getBody(t, ts.URL+"/api/content/public-previews"), &tour); err != nil {
		t.Fatal(err)
	}
	for _, item := range tour.Items {
		if item.Locked || strings.TrimSpace(item.Room.ImageURL) == "" {
			t.Fatalf("tour item %s (%s) is locked or missing its room image: %+v", item.ItemID, item.Difficulty, item)
		}
	}
	if len(tour.Items) != 25 {
		t.Fatalf("gallery tour = %d items, want 25", len(tour.Items))
	}
	for _, id := range site.FreeAccess.ItemIDs {
		item, ok := items[id]
		if !ok || !strings.EqualFold(item.Difficulty, "Easy") || item.Locked || item.AccessTier != "free" {
			t.Fatalf("free step %s is not open Easy: %+v", id, item)
		}
	}
}

func TestFreeAndStarterOpenEveryProblemWithPythonSolutionsOnly(t *testing.T) {
	url := strings.TrimSpace(os.Getenv("TEST_DATABASE_URL"))
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set; use an explicit disposable database")
	}
	t.Setenv("DATABASE_URL", url)
	t.Setenv("RUN_MIGRATIONS", "true")
	t.Setenv("RUN_CONTENT_SEED", "true")
	t.Setenv("PLATFORM_ADMIN_EMAIL", identitykit.PlatformAdminEmail)
	t.Setenv("TRUST_PROXY_HEADERS", "true")

	svc, err := Open(context.Background(), config.Load())
	if err != nil {
		t.Fatalf("open: %v", err)
	}
	defer svc.Close()
	mux := http.NewServeMux()
	svc.Register(mux)
	ts := httptest.NewServer(svc.SessionMiddleware(mux))
	defer ts.Close()

	suffix := time.Now().UnixNano()
	freeClient, _ := newSignedInClientAt(t, ts.URL, fmt.Sprintf("free-easy-%d@example.com", suffix), "Free User", "198.51.100.11")
	starterClient, starterID := newSignedInClientAt(t, ts.URL, fmt.Sprintf("starter-easy-%d@example.com", suffix), "Starter User", "198.51.100.12")
	proClient, proID := newSignedInClientAt(t, ts.URL, fmt.Sprintf("pro-easy-%d@example.com", suffix), "Pro User", "198.51.100.13")

	if _, err := svc.Database().Pool().Exec(context.Background(),
		`insert into billing.accounts (user_id, plan_id, subscription_status, updated_at)
		 values ($1::uuid, 'starter', 'active', now())
		 on conflict (user_id) do update set plan_id = 'starter', subscription_status = 'active', updated_at = now()`, starterID); err != nil {
		t.Fatalf("set starter plan: %v", err)
	}
	svc.auth.InvalidateAuthCache(starterID)
	setProfilePro(t, svc, proID)

	reqJSON := func(client *http.Client, method, path, payload string) (int, []byte) {
		t.Helper()
		var reader io.Reader
		if payload != "" {
			reader = strings.NewReader(payload)
		}
		req, err := http.NewRequest(method, ts.URL+path, reader)
		if err != nil {
			t.Fatal(err)
		}
		if payload != "" {
			req.Header.Set("Content-Type", "application/json")
		}
		res, err := client.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		defer res.Body.Close()
		b, err := io.ReadAll(res.Body)
		if err != nil {
			t.Fatal(err)
		}
		return res.StatusCode, b
	}

	for _, viewer := range []struct {
		name   string
		client *http.Client
	}{
		{name: "free", client: freeClient},
		{name: "starter", client: starterClient},
	} {
		t.Run(viewer.name, func(t *testing.T) {
			status, catBody := reqJSON(viewer.client, http.MethodGet, "/api/content/catalog", "")
			if status != http.StatusOK {
				t.Fatalf("catalog status=%d body=%s", status, catBody)
			}
			items := catalogItems(t, catBody)
			if easy := items["prep-arrays-two-sum"]; easy.Locked || easy.AccessTier != "free" {
				t.Fatalf("%s Easy catalog entry = %+v", viewer.name, easy)
			}
			if med := items["course-schedule"]; med.Locked || med.AccessTier != "free" {
				t.Fatalf("%s Medium catalog entry = %+v", viewer.name, med)
			}

			status, easyProbBody := reqJSON(viewer.client, http.MethodGet, "/api/content/problems/prep-arrays-two-sum", "")
			if status != http.StatusOK {
				t.Fatalf("easy problem status=%d", status)
			}
			var easyProb struct {
				Locked       bool              `json:"locked"`
				Solutions    []json.RawMessage `json:"solutions"`
				SolutionMeta []json.RawMessage `json:"solutionMeta"`
			}
			if err := json.Unmarshal(easyProbBody, &easyProb); err != nil {
				t.Fatal(err)
			}
			if easyProb.Locked || len(easyProb.SolutionMeta) == 0 || len(easyProb.Solutions) == 0 {
				t.Fatalf("%s Easy problem gated: locked=%v solutions=%d", viewer.name, easyProb.Locked, len(easyProb.Solutions))
			}
			solStatus, easySolBody := reqJSON(viewer.client, http.MethodGet, "/api/content/problems/prep-arrays-two-sum/solutions", "")
			if solStatus != http.StatusOK {
				t.Fatalf("%s easy problem /solutions status=%d", viewer.name, solStatus)
			}
			var easySols struct {
				Locked    bool              `json:"locked"`
				Solutions []json.RawMessage `json:"solutions"`
			}
			if err := json.Unmarshal(easySolBody, &easySols); err != nil {
				t.Fatal(err)
			}
			if easySols.Locked || len(easySols.Solutions) == 0 {
				t.Fatalf("%s Easy problem /solutions gated: %+v", viewer.name, easySols)
			}

			status, medProbBody := reqJSON(viewer.client, http.MethodGet, "/api/content/problems/course-schedule", "")
			if status != http.StatusOK {
				t.Fatalf("medium problem preview status=%d", status)
			}
			var medProb struct {
				Locked       bool              `json:"locked"`
				Solutions    []json.RawMessage `json:"solutions"`
				SolutionMeta []json.RawMessage `json:"solutionMeta"`
			}
			if err := json.Unmarshal(medProbBody, &medProb); err != nil {
				t.Fatal(err)
			}
			if medProb.Locked || len(medProb.SolutionMeta) == 0 {
				t.Fatalf("%s Medium problem gated: locked=%v solutions=%d", viewer.name, medProb.Locked, len(medProb.Solutions))
			}
			if inline, _ := solutionLanguages(t, medProbBody); !slices.Equal(inline, []string{"python"}) {
				t.Fatalf("%s problem body carries %v solutions; want Python only", viewer.name, inline)
			}
			solStatus, medSolBody := reqJSON(viewer.client, http.MethodGet, "/api/content/problems/course-schedule/solutions", "")
			if solStatus != http.StatusOK {
				t.Fatalf("%s Medium problem /solutions status=%d", viewer.name, solStatus)
			}
			open, paid := solutionLanguages(t, medSolBody)
			if !slices.Equal(open, []string{"python"}) || !slices.Contains(paid, "go") {
				t.Fatalf("%s solution languages = %v with %v on Pro; want Python only", viewer.name, open, paid)
			}

			roomStatus, roomBody := reqJSON(viewer.client, http.MethodGet, "/api/learn/memory-rooms/prep-arrays-two-sum", "")
			if roomStatus != http.StatusOK {
				t.Fatalf("%s Easy memory room status=%d body=%s", viewer.name, roomStatus, roomBody)
			}
			medRoomStatus, medRoomBody := reqJSON(viewer.client, http.MethodGet, "/api/learn/memory-rooms/course-schedule", "")
			if medRoomStatus != http.StatusOK {
				t.Fatalf("%s Medium memory room status=%d body=%s", viewer.name, medRoomStatus, medRoomBody)
			}
		})
	}

	// Legacy Starter keeps account progress sync (personalization) for every problem.
	progStatus, progBody := reqJSON(starterClient, http.MethodPut, "/api/progress",
		`{"problems":[{"problemId":"prep-arrays-two-sum","attempts":1,"correct":1},{"problemId":"course-schedule","attempts":1,"correct":1}]}`)
	if progStatus != http.StatusOK {
		t.Fatalf("starter PUT /api/progress status=%d body=%s", progStatus, progBody)
	}
	var saved struct {
		Problems []struct {
			ProblemID string `json:"problemId"`
		} `json:"problems"`
	}
	if err := json.Unmarshal(progBody, &saved); err != nil {
		t.Fatal(err)
	}
	if len(saved.Problems) != 2 {
		t.Fatalf("starter progress dropped an open problem: %+v", saved.Problems)
	}

	// Pro opens Medium problem body, memory room, and progress writes.
	proStatus, proMedBytes := reqJSON(proClient, http.MethodGet, "/api/content/problems/course-schedule", "")
	if proStatus != http.StatusOK {
		t.Fatalf("pro problem status=%d", proStatus)
	}
	var proMedBody struct {
		Locked       bool              `json:"locked"`
		Solutions    []json.RawMessage `json:"solutions"`
		SolutionMeta []json.RawMessage `json:"solutionMeta"`
	}
	if err := json.Unmarshal(proMedBytes, &proMedBody); err != nil {
		t.Fatal(err)
	}
	if proMedBody.Locked || len(proMedBody.SolutionMeta) == 0 {
		t.Fatalf("pro Medium problem still locked: solutions=%d", len(proMedBody.Solutions))
	}
	proSolStatus, proMedSolBytes := reqJSON(proClient, http.MethodGet, "/api/content/problems/course-schedule/solutions", "")
	if proSolStatus != http.StatusOK {
		t.Fatalf("pro Medium /solutions status=%d", proSolStatus)
	}
	var proMedSols struct {
		Locked    bool              `json:"locked"`
		Solutions []json.RawMessage `json:"solutions"`
	}
	if err := json.Unmarshal(proMedSolBytes, &proMedSols); err != nil {
		t.Fatal(err)
	}
	if proMedSols.Locked || len(proMedSols.Solutions) == 0 {
		t.Fatalf("pro Medium /solutions still locked: %+v", proMedSols)
	}
	if open, paid := solutionLanguages(t, proMedSolBytes); !slices.Contains(open, "go") || len(paid) != 0 {
		t.Fatalf("pro solution languages = %v with %v withheld; want every language", open, paid)
	}
	proRoomStatus, proRoomBody := reqJSON(proClient, http.MethodGet, "/api/learn/memory-rooms/course-schedule", "")
	if proRoomStatus != http.StatusOK && proRoomStatus != http.StatusNotFound {
		t.Fatalf("pro Medium memory room status=%d body=%s", proRoomStatus, proRoomBody)
	}
	proProgStatus, proProgBody := reqJSON(proClient, http.MethodPut, "/api/progress",
		`{"problems":[{"problemId":"course-schedule","attempts":1,"correct":1}]}`)
	if proProgStatus != http.StatusOK || !strings.Contains(string(proProgBody), "course-schedule") {
		t.Fatalf("pro PUT /api/progress status=%d body=%s", proProgStatus, proProgBody)
	}
}

// solutionLanguages lists the languages a /solutions body carries source for,
// and the ones it names as Pro.
func solutionLanguages(t *testing.T, body []byte) (open, paid []string) {
	t.Helper()
	var payload struct {
		Solutions []struct {
			Language string `json:"language"`
		} `json:"solutions"`
		ProSolutionLanguages []string `json:"proSolutionLanguages"`
	}
	if err := json.Unmarshal(body, &payload); err != nil {
		t.Fatal(err)
	}
	for _, solution := range payload.Solutions {
		if !slices.Contains(open, solution.Language) {
			open = append(open, solution.Language)
		}
	}
	return open, payload.ProSolutionLanguages
}
