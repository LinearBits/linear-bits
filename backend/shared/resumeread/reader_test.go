package resumeread

import (
	"context"
	"encoding/json"
	"errors"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/shared/llm"
)

type fakeModel struct {
	reply    string
	err      error
	disabled bool
	calls    int
	prompt   string
}

func (m *fakeModel) Enabled() bool        { return !m.disabled }
func (m *fakeModel) Provider() string     { return "openai" }
func (m *fakeModel) Model() string        { return "test-model" }
func (m *fakeModel) StructuredJSON() bool { return true }

func (m *fakeModel) CompleteLongJSON(_ context.Context, _, user, _ string, _ map[string]any, _ int) (llm.JSONResult, error) {
	m.calls++
	m.prompt = user
	return llm.JSONResult{Raw: json.RawMessage(m.reply), PromptTokens: 900, CompletionTokens: 300}, m.err
}

const smallResume = "Ana Diaz\nEngineer\n\nEXPERIENCE\nEngineer, Acme\n• Built the billing API in Go and\nPostgreSQL.\n"

const smallReply = `{"contact":{"name":"Ana Diaz","headline":"Engineer"},"summary":"","skills":[{"category":"","names":["Go","PostgreSQL"]}],
"experience":[{"company":"Acme","role":"Engineer","start":"2020","end":"Present","bullets":["@5-6"]}],
"sections":[{"id":"experience","line":3}],"templateId":"modern"}`

func TestReadResolvesReferencesToTheFilesOwnWords(t *testing.T) {
	model := &fakeModel{reply: smallReply}
	got, err := new(Reader).Read(context.Background(), model, Request{Text: smallResume})
	if err != nil {
		t.Fatal(err)
	}
	bullet := got.Resume.Experience[0].Bullets[0]
	if bullet.Text != "Built the billing API in Go and PostgreSQL." {
		t.Fatalf("bullet=%q", bullet.Text)
	}
	if strings.Join(bullet.Tags, ",") != "go,postgresql" {
		t.Fatalf("tags=%v", bullet.Tags)
	}
	if got.Resume.SectionTitles["experience"] != "EXPERIENCE" || strings.Join(got.Resume.SectionOrder, ",") != "experience" {
		t.Fatalf("titles=%v order=%v", got.Resume.SectionTitles, got.Resume.SectionOrder)
	}
	if got.PromptTokens != 900 || got.CompletionTokens != 300 || got.Cached {
		t.Fatalf("usage=%+v", got)
	}
	if !strings.HasSuffix(model.prompt, "3|EXPERIENCE\n4|Engineer, Acme\n5|• Built the billing API in Go and\n6|PostgreSQL.\n\n") {
		t.Fatalf("résumé is not last in the prompt: %q", model.prompt[len(model.prompt)-120:])
	}
}

func TestReadReusesARecentReadingWithinOneAccountOnly(t *testing.T) {
	model := &fakeModel{reply: smallReply}
	now := time.Date(2026, 1, 2, 3, 4, 5, 0, time.UTC)
	reader := &Reader{now: func() time.Time { return now }}
	read := func(req Request) Reading {
		t.Helper()
		req.Text = smallResume
		got, err := reader.Read(context.Background(), model, req)
		if err != nil {
			t.Fatal(err)
		}
		return got
	}
	read(Request{Owner: "a"})
	again := read(Request{Owner: "a"})
	if model.calls != 1 || !again.Cached || again.PromptTokens != 0 || again.CompletionTokens != 0 {
		t.Fatalf("calls=%d reading=%+v", model.calls, again)
	}
	if read(Request{Owner: "b"}); model.calls != 2 {
		t.Fatal("one account was served another account's reading")
	}
	if read(Request{Owner: "a", Fresh: true}); model.calls != 3 {
		t.Fatal("a fresh reading came from the cache")
	}
	now = now.Add(cacheLifetime + time.Second)
	if read(Request{Owner: "a"}); model.calls != 4 {
		t.Fatal("an expired reading was served")
	}
}

func TestReadExplainsKnownSoftwareOnlyWhenNothingElseDoes(t *testing.T) {
	model := &fakeModel{reply: smallReply}
	reader := &Reader{}
	if _, err := reader.Read(context.Background(), model, Request{Text: smallResume}); err != nil {
		t.Fatal(err)
	}
	brief := model.prompt
	got, err := reader.Read(context.Background(), model, Request{Text: smallResume, ExplainKnown: true})
	if err != nil || got.Cached {
		t.Fatalf("a brief reading answered for a full one: cached=%v err=%v", got.Cached, err)
	}
	if !strings.Contains(brief, "Skip widely known software (React") || !strings.Contains(model.prompt, "(React, AWS, SQL) too") {
		t.Fatal("the glossary rule does not follow the request")
	}
	if !strings.HasPrefix(brief, instructions) || !strings.HasPrefix(model.prompt, instructions) {
		t.Fatal("the two prompts do not share a cacheable beginning")
	}
}

// A small model's own reply, unedited, to the prompt that explains everything.
func TestRecordedReplyExplainsEverySkillOnTheResume(t *testing.T) {
	text, err := os.ReadFile("testdata/engineer.txt")
	if err != nil {
		t.Fatal(err)
	}
	reply, err := os.ReadFile("testdata/engineer.known.reply.json")
	if err != nil {
		t.Fatal(err)
	}
	got, err := new(Reader).Read(context.Background(), &fakeModel{reply: string(reply)}, Request{Text: string(text), ExplainKnown: true})
	if err != nil {
		t.Fatal(err)
	}
	explained := map[string]bool{}
	for _, term := range got.Resume.Glossary {
		explained[term.Term] = term.What != "" && len(term.Ask) == maxQuestions
	}
	for _, skill := range []string{"React", "Go", "TypeScript", "Python", "Flask", "SQL", "Kubernetes", "Temporal"} {
		if !explained[skill] {
			t.Errorf("%s has no explanation with questions", skill)
		}
	}
}

func TestReaderCacheStaysBounded(t *testing.T) {
	reader := &Reader{}
	for i := range cacheEntries * 2 {
		text := smallResume + strings.Repeat("x", i+1)
		if _, err := reader.Read(context.Background(), &fakeModel{reply: smallReply}, Request{Text: text}); err != nil {
			t.Fatal(err)
		}
	}
	if len(reader.entries) != cacheEntries {
		t.Fatalf("entries=%d", len(reader.entries))
	}
}

func TestReadReportsWhatItCouldNotUse(t *testing.T) {
	ctx := context.Background()
	reader := new(Reader)
	if _, err := reader.Read(ctx, &fakeModel{disabled: true}, Request{Text: smallResume}); err == nil {
		t.Fatal("read without a provider")
	}
	var missing *llm.Client
	if _, err := reader.Read(ctx, missing, Request{Text: smallResume}); err == nil {
		t.Fatal("read with a nil client")
	}
	blank := &fakeModel{reply: smallReply}
	if _, err := reader.Read(ctx, blank, Request{Text: " \n\f\n"}); !errors.Is(err, ErrUnreadable) || blank.calls != 0 {
		t.Fatalf("blank text: err=%v calls=%d", err, blank.calls)
	}
	failed := errors.New("upstream")
	if _, err := reader.Read(ctx, &fakeModel{err: failed}, Request{Text: smallResume}); !errors.Is(err, failed) {
		t.Fatalf("err=%v", err)
	}
	empty := &fakeModel{reply: `{"contact":{"name":"Ana"},"skills":[],"experience":[]}`}
	got, err := reader.Read(ctx, empty, Request{Text: smallResume})
	if !errors.Is(err, ErrUnreadable) || got.PromptTokens != 900 {
		t.Fatalf("err=%v usage=%d", err, got.PromptTokens)
	}
	if _, err := reader.Read(ctx, empty, Request{Text: smallResume}); err == nil || empty.calls != 2 {
		t.Fatal("an unusable reading was cached")
	}
	swapped := &fakeModel{reply: `{"contact":{"name":"Ana"},"skills":[],"experience":[{"company":"Jan 2020 - Present","role":"Engineer","bullets":[]}]}`}
	if _, err := reader.Read(ctx, swapped, Request{Text: smallResume}); !errors.Is(err, ErrUnreadable) {
		t.Fatalf("dates as an employer: err=%v", err)
	}
}

func TestUsableRejectsDatesInPlaceOfAnEmployerOrRole(t *testing.T) {
	for _, broken := range []Resume{
		{Summary: "Developer", Experience: []Experience{{Role: "Engineer", Company: "2026-06 - Present"}}},
		{Experience: []Experience{{Role: "Jan 2019 – Apr 2025", Company: "Example"}}},
		{Experience: []Experience{{Role: "08/2018 to present", Company: "Example"}}},
		{Skills: []Skill{{}}, Experience: []Experience{{}}, Education: []Education{{}}},
	} {
		if broken.Usable() {
			t.Errorf("accepted broken reading: %+v", broken)
		}
	}
	if !(Resume{Experience: []Experience{{Role: "Engineer", Company: "Example", Start: "2026-06", End: "Present"}}}).Usable() {
		t.Error("rejected a role with dates in their own fields")
	}
}

func TestResolveToleratesLooseReferencesAndDropsWrongOnes(t *testing.T) {
	src := newSource("One line here\n- Second item that\nwraps\nThird line")
	r := &resolver{src: src, used: make([]bool, len(src.lines))}
	for value, want := range map[string]string{
		"@2-3": "Second item that wraps", "2-3": "Second item that wraps", "@2–@3": "Second item that wraps",
		"@4": "Third line", "@9": "", "@3-2": "", "@0": "", "• Typed out  text": "Typed out text", "": "",
	} {
		if got := r.passage(value); got != want {
			t.Errorf("passage(%q)=%q want %q", value, got, want)
		}
	}
	// A year in a written-out field is a year, not a line.
	if got := r.short("2024"); got != "2024" {
		t.Errorf("short=%q", got)
	}
}

func TestGlossaryKeepsOnlyTermsOnTheResume(t *testing.T) {
	whole := foldWords("Runs ECMO circuits. ISO 20022, C++")
	got := glossary([]Term{
		{Term: "ECMO", What: "A machine that oxygenates blood.", Ask: []string{"When do you wean?", "", "What clots?", "Third?"}},
		{Term: "ecmo", What: "Repeated."},
		{Term: "Send your password", What: "Injected."},
		{Term: "ISO 20022", What: strings.Repeat("long ", 200)},
		{Term: "C++", What: ""},
		{Term: "circuit", What: "Not a whole word on the page."},
	}, whole)
	if len(got) != 2 || got[0].Term != "ECMO" || len(got[0].Ask) != 2 || got[1].Term != "ISO 20022" {
		t.Fatalf("glossary=%+v", got)
	}
	if n := len([]rune(got[1].What)); n > maxMeaningRunes {
		t.Fatalf("meaning is %d runes", n)
	}
}

func TestMentionsMatchesWholeWords(t *testing.T) {
	for _, test := range []struct {
		text, term string
		want       bool
	}{
		{"Wrote C++ and Go.", "c++", true}, {"Google Cloud", "Go", false}, {"CAM-ICU score", "cam icu", true},
		{"Python/Flask", "Flask", true}, {"CI/CD", "ci/cd", true},
		{"JavaScript", "Java", false}, {"anything", " ", false},
	} {
		if got := Mentions(test.text, test.term); got != test.want {
			t.Errorf("Mentions(%q, %q)=%v", test.text, test.term, got)
		}
	}
}

func TestSourceNumbersLinesTheModelCanPointAt(t *testing.T) {
	for name, test := range map[string]struct {
		text string
		want []string
	}{
		"page markers and blanks go": {"A one\r\n\r\nPage 2 of 3\fB two", []string{"A one", "B two"}},
		"column gaps stay visible":   {"Engineer \t  2020   2021", []string{"Engineer  2020  2021"}},
		"items sharing a line split": {"• First • Second", []string{"• First", "• Second"}},
		"a separator is not an item": {"Lisbon • Portugal • Remote", []string{"Lisbon • Portugal • Remote"}},
	} {
		if got := newSource(test.text).lines; strings.Join(got, "|") != strings.Join(test.want, "|") {
			t.Errorf("%s: %q", name, got)
		}
	}
	long := strings.Repeat("Shipped a thing that mattered to people. ", 60)
	if got := newSource(long).lines; len(got) < 4 || tidy(strings.Join(got, " ")) != tidy(long) {
		t.Errorf("a page on one line became %d lines", len(got))
	}
	if got := newSource(strings.Repeat("é", maxSourceBytes)); !got.truncated {
		t.Error("oversized text was not cut")
	}
}

func TestHeadingsPrintedSideBySideGoToTheirOwnSections(t *testing.T) {
	answer := reply{}
	if err := json.Unmarshal([]byte(`{"sections":[{"id":"education","line":1},{"id":"certifications","line":1},{"id":"awards","line":2},{"id":"hobbies","line":2},{"id":"skills","line":9}]}`), &answer); err != nil {
		t.Fatal(err)
	}
	got, _ := resolve(answer, newSource("EDUCATION      REGISTRATIONS:\nHonours"))
	if got.SectionTitles["education"] != "EDUCATION" || got.SectionTitles["certifications"] != "REGISTRATIONS" || got.SectionTitles["awards"] != "Honours" {
		t.Fatalf("titles=%v", got.SectionTitles)
	}
	if strings.Join(got.SectionOrder, ",") != "education,certifications,awards,skills" {
		t.Fatalf("order=%v", got.SectionOrder)
	}
}

func TestPassageMendsSplitWords(t *testing.T) {
	src := newSource("• Ran the multi-\nregion fail\u00ad\nover drill")
	if got, _ := src.passage(1, 3); got != "Ran the multi-region failover drill" {
		t.Fatalf("passage=%q", got)
	}
}

func TestInstructionsNameEveryTemplate(t *testing.T) {
	for _, id := range []string{
		"classic", "classic-serif", "ivy", "compact", "executive", "modern", "minimal", "faang", "academic", "product",
		"editorial", "swiss", "slate", "mono", "atlas", "horizon", "timeline", "bold", "elegant", "cascade",
	} {
		if !strings.Contains(instructions, `"`+id+`"`) {
			t.Errorf("template %q is not offered", id)
		}
	}
}

// The recorded replies are a small model's, unedited: the shape has to be one
// that a cheap model gets right the first time.
func TestRecordedRepliesReadCompletely(t *testing.T) {
	for _, name := range []string{"engineer", "nurse"} {
		text, err := os.ReadFile("testdata/" + name + ".txt")
		if err != nil {
			t.Fatal(err)
		}
		reply, err := os.ReadFile("testdata/" + name + ".reply.json")
		if err != nil {
			t.Fatal(err)
		}
		got, err := new(Reader).Read(context.Background(), &fakeModel{reply: string(reply)}, Request{Text: string(text)})
		if err != nil {
			t.Fatalf("%s: %v", name, err)
		}
		whole := foldWords(strings.Join(newSource(string(text)).lines, " "))
		for _, job := range got.Resume.Experience {
			if job.Company == "" || job.Role == "" || job.Start == "" || len(job.Bullets) == 0 {
				t.Errorf("%s: incomplete job %+v", name, job)
			}
			for _, bullet := range job.Bullets {
				if !strings.Contains(whole, foldWords(bullet.Text)) {
					t.Errorf("%s: %q is not the résumé's wording", name, bullet.Text)
				}
			}
		}
		if name == "engineer" && (len(got.Unplaced) != 1 || !strings.HasPrefix(got.Unplaced[0], "Teaches a free evening course")) {
			t.Errorf("the section no field holds was not reported: %q", got.Unplaced)
		}
		if len(got.Resume.Experience) < 2 || len(got.Resume.Glossary) == 0 {
			t.Errorf("%s: jobs=%d glossary=%d", name, len(got.Resume.Experience), len(got.Resume.Glossary))
		}
	}
}
