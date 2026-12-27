package mail

import (
	"context"
	"os"
	"strings"
	"testing"
)

func TestInlineBoldAndCodeFormatAfterEscaping(t *testing.T) {
	rendered, err := NewRenderer().Render(TemplateNotification, NotificationData{
		Preheader: "Custom inbox hook preview.",
		Title:     "Formatting test",
		Message:   "Read **bold <script>alert(1)</script>** and run `O(log n)` at https://linearbits.com/learn?a=1&b=**raw**.",
	})
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(rendered, "<script>") {
		t.Fatal("raw script tag leaked through inline formatting")
	}
	for _, want := range []string{
		"Custom inbox hook preview.",
		`<strong class="lb-h" style="color:#0a1f1c;font-weight:700">bold &lt;script&gt;alert(1)&lt;/script&gt;</strong>`,
		`<code class="lb-code-inline"`,
		`>O(log n)</code>`,
		`href="https://linearbits.com/learn?a=1&amp;b=**raw**"`,
	} {
		if !strings.Contains(rendered, want) {
			t.Errorf("rendered HTML missing %q", want)
		}
	}
}

func TestAllCuratedProblemSetsMatchCanonicalSeed(t *testing.T) {
	seedBytes, err := os.ReadFile("../../db/seeds/content_seed.sql")
	if err != nil {
		t.Fatal(err)
	}
	seed := string(seedBytes)
	sets := map[string][]PracticeProblem{
		"starter":      StarterPracticeProblems("https://learn-dev.linearbits.com"),
		"windowGreedy": WindowAndGreedyPracticeProblems("https://learn-dev.linearbits.com"),
		"treeBack":     TreeAndBacktrackingPracticeProblems("https://learn-dev.linearbits.com"),
		"cycleSort":    CycleAndSortPracticeProblems("https://learn-dev.linearbits.com"),
	}
	for name, problems := range sets {
		if len(problems) != 3 {
			t.Errorf("%s set has %d problems, want 3", name, len(problems))
		}
		for _, p := range problems {
			id := practiceProblemSeedID(t, p.URL)
			if !strings.Contains(seed, "('"+id+"', '"+p.Title+"', '"+p.Difficulty+"'") {
				t.Errorf("%s problem %q (%s) does not match canonical content_seed.sql", name, p.Title, id)
			}
			if p.Complexity == "" || p.Summary == "" || p.InterviewFocus == "" {
				t.Errorf("%s problem %q missing metadata", name, p.Title)
			}
		}
	}
}

func TestGrowthTemplatesSendWithOneClickUnsubscribeAndRichMarkup(t *testing.T) {
	sender := &capturingDeliverer{}
	svc := NewService(sender, Config{})
	ctx := context.Background()
	unsub := "https://linearbits.com/api/learning-email/unsubscribe?token=abc"

	if err := svc.SendFeatureSpotlight(ctx, "ada@example.com", FeatureSpotlightData{
		UserName: "Ada", Title: "Practicing system design on a blank doc?",
		Story: "**Actually build it** on a live canvas.", CardTitle: "Interview Canvas",
		CardBody: "Draw live diagrams.", ActionURL: "https://linearbits.com/interviews",
		UnsubscribeURL: unsub,
	}); err != nil {
		t.Fatal(err)
	}
	if err := svc.SendProblemChallenge(ctx, "ada@example.com", ProblemChallengeData{
		UserName: "Ada", Title: "Weekly Challenge", ProblemTitle: "Longest Substring",
		Difficulty: "Medium", TimeTarget: "O(n)", ExampleInput: `s = "abcabcbb"`, ExampleOutput: "3",
		ActionURL: "https://linearbits.com/learn/studio?item=longest-substring&focus=problem", UnsubscribeURL: unsub,
	}); err != nil {
		t.Fatal(err)
	}
	if err := svc.SendWeeklyDigest(ctx, "ada@example.com", WeeklyDigestData{
		UserName: "Ada", Title: "Your week", Days: []ActivityDay{{Label: "Mon", Active: true}, {Label: "Tue", Active: false}},
		Stats: []Stat{{Value: "4 days", Label: "Active"}}, ActionURL: "https://linearbits.com/learn", UnsubscribeURL: unsub,
	}); err != nil {
		t.Fatal(err)
	}
	if err := svc.SendInterviewPlaybook(ctx, "ada@example.com", InterviewPlaybookData{
		UserName: "Ada", Title: "Sprint", Intro: "Run this drill.",
		Stages:    []QuickOption{{Tag: "Stage 1", Title: "Blindspot Quiz", ActionURL: "https://linearbits.com/learn/dojo"}},
		ActionURL: "https://linearbits.com/learn/plans", UnsubscribeURL: unsub,
	}); err != nil {
		t.Fatal(err)
	}
	if err := svc.SendMilestoneCelebration(ctx, "ada@example.com", MilestoneCelebrationData{
		UserName: "Ada", Title: "7 days straight", BadgeLabel: "Milestone", Metric: "7-Day Streak",
		Message: "Keep going.", ActionURL: "https://linearbits.com/learn", UnsubscribeURL: unsub,
	}); err != nil {
		t.Fatal(err)
	}
	if err := svc.SendReengagementSpark(ctx, "ada@example.com", ReengagementSparkData{
		UserName: "Ada", Title: "5-minute comeback", Intro: "Pick one option.",
		Options:   []QuickOption{{Tag: "2 min", Title: "Visual Replay", ActionURL: "https://linearbits.com/learn/memory/rooms#p/reverse-linked-list"}},
		ActionURL: "https://linearbits.com/learn", UnsubscribeURL: unsub,
	}); err != nil {
		t.Fatal(err)
	}
	if err := svc.SendProductLaunch(ctx, "ada@example.com", ProductLaunchData{
		UserName: "Ada", Title: "What's new", Intro: "New tools.",
		Features:  []LaunchFeature{{Badge: "New", Title: "Memory Rooms", ActionURL: "https://linearbits.com/learn/memory/rooms"}},
		ActionURL: "https://linearbits.com/learn", UnsubscribeURL: unsub,
	}); err != nil {
		t.Fatal(err)
	}

	if len(sender.got) != 7 {
		t.Fatalf("sent %d messages, want 7", len(sender.got))
	}
	for i, m := range sender.got {
		if m.ListUnsubscribeURL != unsub {
			t.Errorf("message %d (%s): ListUnsubscribeURL = %q, want %q", i, m.Subject, m.ListUnsubscribeURL, unsub)
		}
		if strings.Count(m.HTML, ">Unsubscribe</a>") < 2 {
			t.Errorf("message %d (%s): expected Unsubscribe in both body and footer", i, m.Subject)
		}
		if strings.TrimSpace(m.Text) == "" || strings.Contains(m.Text, "<table") {
			t.Errorf("message %d (%s): invalid plain-text part", i, m.Subject)
		}
	}
}

func TestPracticeCardsRenderCleanPlainTextWithoutCollision(t *testing.T) {
	parts, err := NewRenderer().RenderParts(TemplateNotification, NotificationData{
		Title:    "Practice",
		Message:  "Pick one.",
		Problems: StarterPracticeProblems("https://linearbits.com"),
	})
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(parts.Text, "focusBinary SearchEasy") {
		t.Errorf("plain-text extraction collided problem title and difficulty:\n%s", parts.Text)
	}
	for _, want := range []string{"Binary Search", "O(log n)", "Practice problem"} {
		if !strings.Contains(parts.Text, want) {
			t.Errorf("plain-text missing %q:\n%s", want, parts.Text)
		}
	}
}

func TestWorldTemplatesSendWithOneClickUnsubscribeAndScenes(t *testing.T) {
	sender := &capturingDeliverer{}
	svc := NewService(sender, Config{})
	ctx := context.Background()
	unsub := "https://linearbits.com/api/learning-email/unsubscribe?token=world"

	if err := svc.SendMemoryRoomTour(ctx, "ada@example.com", MemoryRoomTourData{
		UserName: "Ada", Title: "Two Sum II Room", Intro: "Walk through the brass clamps.",
		SceneKey: SceneTwoSumRoom, SceneCaption: "Two brass clamps on a sorted rail.",
		Inference: CausalInference{
			Paradox:     "Why brute force checks `O(n²)` pairs <script>alert(1)</script>.",
			Question:    "What single clamp move discards a row?",
			Invariant:   "**Move the clamp** that cannot reach the target.",
			CodeMapping: "if sum > target { right-- } else { left++ }",
		},
		GuideID: "leo", GuidePitch: "Leo guards the sorted rails.",
		ActionURL: "https://linearbits.com/learn/memory/rooms#p/two-sum-sorted", UnsubscribeURL: unsub,
	}); err != nil {
		t.Fatal(err)
	}
	if err := svc.SendPatternSimilarity(ctx, "ada@example.com", PatternSimilarityData{
		UserName: "Ada", Title: "Unlock 4 twins", Intro: "One skeleton, four prompts.",
		SceneKey: SceneLinkedListCycle, AnchorTitle: "Two Sum II", AnchorPattern: "Two Pointers",
		AnchorURL: "https://linearbits.com/learn/memory/rooms#p/two-sum-sorted",
		Neighbors: []SimilarNeighbor{
			{Title: "Container With Most Water", Relation: "Shared code shape", Why: "Same inward clamp.", URL: "https://linearbits.com/learn/studio?item=prep-arrays-trap-most-water&focus=problem"},
		},
		ActionURL: "https://linearbits.com/learn/memory/code-to-pattern", UnsubscribeURL: unsub,
	}); err != nil {
		t.Fatal(err)
	}
	if err := svc.SendCharacterGuide(ctx, "ada@example.com", CharacterGuideData{
		UserName: "Ada", Title: "Meet Big O City", Intro: "Guides for every pattern.",
		LeadGuideID: "leo", LeadGuidePitch: "Lead guide of Two Pointers.",
		SceneKey: SceneBFSGigabyte, RosterHeading: "More guides",
		RosterGuideIDs: []string{"dex", "bitty", "h", "tya"},
		ActionURL:      "https://linearbits.com/learn/memory", UnsubscribeURL: unsub,
	}); err != nil {
		t.Fatal(err)
	}
	if err := svc.SendVisualAnimationWalk(ctx, "ada@example.com", VisualAnimationWalkData{
		UserName: "Ada", Title: "Sliding Window Replay", Intro: "Three frames of state.",
		SceneKey: SceneSlidingWindow, FramesHeading: "Frame by frame",
		Frames: []AnimationFrame{
			{FrameLabel: "Frame 1", Title: "Expand right", State: "[a b c] window = 3", Body: "All unique."},
			{FrameLabel: "Frame 2", Title: "Collision", State: "a [b c a]", Body: "Shrink left past duplicate."},
		},
		ActionURL: "https://linearbits.com/learn/studio?item=longest-substring&focus=problem", UnsubscribeURL: unsub,
	}); err != nil {
		t.Fatal(err)
	}

	if len(sender.got) != 4 {
		t.Fatalf("sent %d messages, want 4", len(sender.got))
	}
	wantSubstrings := [][]string{
		{"scene-two-sum-room.jpg", "avatar-leo.png", "&lt;script&gt;alert(1)&lt;/script&gt;", "Invariant Rule"},
		{"scene-linked-list-cycle.jpg", "Shared code shape", "Container With Most Water"},
		{"scene-bfs-gigabyte.jpg", "avatar-bitty.png", "avatar-h.png", "avatar-tya.png"},
		{"scene-sliding-window.jpg", "Expand right", "[a b c] window = 3"},
	}
	for i, m := range sender.got {
		if m.ListUnsubscribeURL != unsub {
			t.Errorf("message %d (%s): ListUnsubscribeURL = %q, want %q", i, m.Subject, m.ListUnsubscribeURL, unsub)
		}
		if strings.Count(m.HTML, ">Unsubscribe</a>") < 2 {
			t.Errorf("message %d (%s): expected Unsubscribe in both body and footer", i, m.Subject)
		}
		if strings.Contains(m.HTML, "<script>") {
			t.Errorf("message %d (%s): raw script tag leaked into HTML", i, m.Subject)
		}
		if strings.TrimSpace(m.Text) == "" || strings.Contains(m.Text, "<table") {
			t.Errorf("message %d (%s): invalid plain-text part", i, m.Subject)
		}
		for _, want := range wantSubstrings[i] {
			if !strings.Contains(m.HTML, want) {
				t.Errorf("message %d (%s): HTML missing %q", i, m.Subject, want)
			}
		}
	}
}

func TestNoCatalogSampleLinksToAdminOnlyAnimationHub(t *testing.T) {
	for _, s := range allSamples(t) {
		if strings.Contains(s.html, "/learn/animation-hub") {
			t.Errorf("%s %s links to admin-only /learn/animation-hub route", s.kind, s.id)
		}
	}
}
