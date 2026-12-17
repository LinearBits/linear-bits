package main

import (
	"encoding/json"
	"os"
	"path/filepath"
	"reflect"
	"sort"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/domains/learning/content"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learning"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// wireTypes is the compiled counterpart of every exported struct the generator
// emits. The generator reads source, not compiled types, so this is what lets
// the test ask encoding/json itself whether the generated shape is true.
var wireTypes = map[string]reflect.Type{
	"content.ContentItem":           reflect.TypeFor[content.ContentItem](),
	"content.ContentItemRevision":   reflect.TypeFor[content.ContentItemRevision](),
	"content.ContentCheckpoint":     reflect.TypeFor[content.ContentCheckpoint](),
	"content.ContentTopic":          reflect.TypeFor[content.ContentTopic](),
	"content.ContentCourse":         reflect.TypeFor[content.ContentCourse](),
	"content.ContentCatalogSummary": reflect.TypeFor[content.ContentCatalogSummary](),
	"content.ContentSolutionMeta":   reflect.TypeFor[content.ContentSolutionMeta](),
	"content.ContentSolution":       reflect.TypeFor[content.ContentSolution](),
	"content.ContentSolutionMeta":   reflect.TypeFor[content.ContentSolutionMeta](),
	"content.ContentChoice":         reflect.TypeFor[content.ContentChoice](),
	"content.ContentQuestion":       reflect.TypeFor[content.ContentQuestion](),
	"content.ContentPatternQuest":   reflect.TypeFor[content.ContentPatternQuest](),
	"content.ContentProblem":        reflect.TypeFor[content.ContentProblem](),
	"content.ProblemAnimation":      reflect.TypeFor[content.ProblemAnimation](),
	"content.PatternCard":           reflect.TypeFor[content.PatternCard](),
	"content.CourseInput":           reflect.TypeFor[content.CourseInput](),
	"content.TopicInput":            reflect.TypeFor[content.TopicInput](),
	"content.ItemInput":             reflect.TypeFor[content.ItemInput](),
	"content.ProblemInput":          reflect.TypeFor[content.ProblemInput](),
	"content.ReorderItemInput":      reflect.TypeFor[content.ReorderItemInput](),
	"content.QuestionInput":         reflect.TypeFor[content.QuestionInput](),
	"content.PatternCardInput":      reflect.TypeFor[content.PatternCardInput](),

	"entitlement.Catalog":        reflect.TypeFor[entitlement.Catalog](),
	"entitlement.Service":        reflect.TypeFor[entitlement.Service](),
	"entitlement.EntitlementDef": reflect.TypeFor[entitlement.EntitlementDef](),
	"entitlement.Plan":           reflect.TypeFor[entitlement.Plan](),
	"entitlement.PlanPrice":      reflect.TypeFor[entitlement.PlanPrice](),
	"entitlement.PlanAllowance":  reflect.TypeFor[entitlement.PlanAllowance](),
	"entitlement.Offer":          reflect.TypeFor[entitlement.Offer](),
	"entitlement.PricingContext": reflect.TypeFor[entitlement.PricingContext](),
	"entitlement.TokenPrice":     reflect.TypeFor[entitlement.TokenPrice](),

	"entitlementkit.UnlockHint": reflect.TypeFor[entitlementkit.UnlockHint](),

	"learning.Assignment":             reflect.TypeFor[learning.Assignment](),
	"learning.LearnerSharing":         reflect.TypeFor[learning.LearnerSharing](),
	"learning.CoachingPeer":           reflect.TypeFor[learning.CoachingPeer](),
	"learning.LearnerSkillSnapshot":   reflect.TypeFor[learning.LearnerSkillSnapshot](),
	"learning.LearnerSnapshot":        reflect.TypeFor[learning.LearnerSnapshot](),
	"learning.LearningEvidence":       reflect.TypeFor[learning.LearningEvidence](),
	"learning.CoachingNote":           reflect.TypeFor[learning.CoachingNote](),
	"learning.EducatorLearnerDetail":  reflect.TypeFor[learning.EducatorLearnerDetail](),
	"learning.LearningEvent":          reflect.TypeFor[learning.LearningEvent](),
	"learning.LearningRecommendation": reflect.TypeFor[learning.LearningRecommendation](),

	"identitykit.Profile": reflect.TypeFor[identitykit.Profile](),
}

func backendRoot(t *testing.T) string {
	t.Helper()
	root, err := findBackendRoot()
	if err != nil {
		t.Fatal(err)
	}
	return root
}

func TestCommittedFilesAreCurrent(t *testing.T) {
	root := backendRoot(t)
	files, err := generate(root, wirePackages, nonNilFields, typeOverrides)
	if err != nil {
		t.Fatal(err)
	}
	stale, err := syncFiles(filepath.Join(filepath.Dir(root), filepath.FromSlash(defaultOutput)), files, true)
	if err != nil {
		t.Fatal(err)
	}
	if len(stale) > 0 {
		t.Fatalf("generated API types are stale; run `%s`: %v", regenerateHint, stale)
	}
}

// TestGeneratedShapesMatchEncodingJSON marshals a zero and a fully populated
// value of every wire struct and compares the keys encoding/json wrote with the
// keys the generator declared required, optional and nullable.
func TestGeneratedShapesMatchEncodingJSON(t *testing.T) {
	g, err := build(backendRoot(t), wirePackages, nonNilFields, typeOverrides)
	if err != nil {
		t.Fatal(err)
	}
	seen := map[string]bool{}
	for _, pkg := range g.packages {
		for _, model := range pkg.structs {
			name := pkg.name + "." + model.goName
			typ, ok := wireTypes[name]
			if !ok {
				if model.goName[0] >= 'a' && model.goName[0] <= 'z' {
					continue
				}
				t.Errorf("%s is generated but missing from wireTypes in this test", name)
				continue
			}
			seen[name] = true
			dir := response
			if !model.dirs[response] {
				dir = request
			}
			var required, all []string
			nullable := map[string]bool{}
			for _, field := range model.fields {
				optional, null := g.shape(model, field, response)
				all = append(all, field.jsonName)
				if !optional {
					required = append(required, field.jsonName)
				}
				_, declaredNonNil := nonNilFields[name+"."+field.goName]
				nullable[field.jsonName] = null || declaredNonNil || field.ref.kind == kindAny
			}

			full := reflect.New(typ).Elem()
			populate(full, 0)
			if got := marshalKeys(t, full.Interface()); !equalSets(keysOf(got), all) {
				t.Errorf("%s: a populated value marshals keys %v, the generator declares %v", name, keysOf(got), all)
			}
			if dir == request {
				continue
			}
			zero := marshalKeys(t, reflect.New(typ).Elem().Interface())
			if !equalSets(keysOf(zero), required) {
				t.Errorf("%s: a zero value marshals keys %v, the generator declares required %v", name, keysOf(zero), required)
			}
			for key, raw := range zero {
				if string(raw) == "null" && !nullable[key] {
					t.Errorf("%s.%s marshals as null but is generated as non-null", name, key)
				}
			}
		}
	}
	for name := range wireTypes {
		if !seen[name] {
			t.Errorf("wireTypes lists %s, which the generator no longer emits", name)
		}
	}
}

func marshalKeys(t *testing.T, value any) map[string]json.RawMessage {
	t.Helper()
	data, err := json.Marshal(value)
	if err != nil {
		t.Fatal(err)
	}
	var keys map[string]json.RawMessage
	if err := json.Unmarshal(data, &keys); err != nil {
		t.Fatal(err)
	}
	return keys
}

func keysOf(m map[string]json.RawMessage) []string {
	keys := make([]string, 0, len(m))
	for key := range m {
		keys = append(keys, key)
	}
	sort.Strings(keys)
	return keys
}

func equalSets(a, b []string) bool {
	a, b = append([]string(nil), a...), append([]string(nil), b...)
	sort.Strings(a)
	sort.Strings(b)
	return reflect.DeepEqual(a, b)
}

func populate(v reflect.Value, depth int) {
	if depth > 6 {
		return
	}
	switch v.Kind() {
	case reflect.String:
		v.SetString("x")
	case reflect.Bool:
		v.SetBool(true)
	case reflect.Int, reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64:
		v.SetInt(1)
	case reflect.Uint, reflect.Uint8, reflect.Uint16, reflect.Uint32, reflect.Uint64:
		v.SetUint(1)
	case reflect.Float32, reflect.Float64:
		v.SetFloat(1.5)
	case reflect.Pointer:
		v.Set(reflect.New(v.Type().Elem()))
		populate(v.Elem(), depth+1)
	case reflect.Slice:
		if v.Type() == reflect.TypeFor[json.RawMessage]() {
			v.SetBytes([]byte(`{"k":1}`))
			return
		}
		slice := reflect.MakeSlice(v.Type(), 1, 1)
		populate(slice.Index(0), depth+1)
		v.Set(slice)
	case reflect.Map:
		key := reflect.New(v.Type().Key()).Elem()
		populate(key, depth+1)
		value := reflect.New(v.Type().Elem()).Elem()
		populate(value, depth+1)
		m := reflect.MakeMap(v.Type())
		m.SetMapIndex(key, value)
		v.Set(m)
	case reflect.Struct:
		if v.Type() == reflect.TypeFor[time.Time]() {
			v.Set(reflect.ValueOf(time.Unix(1_700_000_000, 0).UTC()))
			return
		}
		for i := range v.NumField() {
			if v.Type().Field(i).IsExported() {
				populate(v.Field(i), depth+1)
			}
		}
	case reflect.Interface:
		v.Set(reflect.ValueOf("x"))
	}
}

const fixtureSource = `package fix

import (
	"encoding/json"
	"time"
)

type Color string

const (
	Red  Color = "red"
	Blue Color = "blue"
)

type Level int

const (
	Low Level = iota
	High
)

type Base struct {
	ID string ` + "`json:\"id\"`" + `
}

type inner struct {
	Note *string ` + "`json:\"note\"`" + `
}

type Sample struct {
	Base
	Color    Color             ` + "`json:\"color\"`" + `
	Level    Level             ` + "`json:\"level,omitempty\"`" + `
	At       time.Time         ` + "`json:\"at,omitempty\"`" + `
	Until    *time.Time        ` + "`json:\"until,omitempty\"`" + `
	Raw      json.RawMessage   ` + "`json:\"raw\"`" + `
	Tags     []string          ` + "`json:\"tags\"`" + `
	Kept     []string          ` + "`json:\"kept\"`" + `
	Labels   map[string]*inner ` + "`json:\"labels,omitempty\"`" + `
	Blob     []byte            ` + "`json:\"blob\"`" + `
	Secret   string            ` + "`json:\"-\"`" + `
	Odd      string            ` + "`json:\"odd-name\"`" + `
	Untagged bool
	hidden   int
}

type SampleInput struct {
	ID    string   ` + "`json:\"id\"`" + `
	Title *string  ` + "`json:\"title\"`" + `
	Tags  []string ` + "`json:\"tags\"`" + `
	Draft bool     ` + "`json:\"draft,omitempty\"`" + `
}
`

const fixtureOutput = `/**
 * GENERATED by backend/cmd/gen-api-types from the Go wire structs in
 * backend/fix. Do not edit: change the Go struct, then run
 * ` + "`npm --prefix web run build-api-types`" + `.
 */

/** Go: fix.Color */
export type Color = 'blue' | 'red';

/** Go: fix.inner */
export interface Inner {
  note: string | null;
}

/** Go: fix.Level */
export type Level = 0 | 1;

/** Go: fix.Sample */
export interface Sample {
  id: string;
  color: Color;
  level?: Level;
  at: string;
  until?: string;
  raw: unknown;
  tags: string[] | null;
  kept: string[];
  labels?: Record<string, Inner | null>;
  blob: string | null;
  'odd-name': string;
  Untagged: boolean;
}

/** Go: fix.SampleInput (request body) */
export interface SampleInput {
  id: string;
  title?: string | null;
  tags?: string[] | null;
  draft?: boolean;
}
`

func writeFixture(t *testing.T, source string) string {
	t.Helper()
	root := t.TempDir()
	if err := os.MkdirAll(filepath.Join(root, "fix"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(root, "fix", "fix.go"), []byte(source), 0o644); err != nil {
		t.Fatal(err)
	}
	return root
}

var fixtureRoots = []wirePackage{{Dir: "fix", Roots: []root{{"Sample", response}, {"SampleInput", request}}}}

func TestFixtureOutput(t *testing.T) {
	files, err := generate(writeFixture(t, fixtureSource), fixtureRoots,
		map[string]string{"fix.Sample.Kept": "test"}, typeOverrides)
	if err != nil {
		t.Fatal(err)
	}
	if got := files["fix.ts"]; got != fixtureOutput {
		t.Fatalf("unexpected output:\n%s", got)
	}
}

func TestGenerationStopsOnWhatItCannotDescribe(t *testing.T) {
	header := "package fix\n\nimport \"net/url\"\n\nvar _ url.URL\n\n"
	cases := map[string]struct {
		source string
		nonNil map[string]string
		want   string
	}{
		"custom marshaller": {
			source: header + "type Money struct{ Cents int }\n\nfunc (m Money) MarshalJSON() ([]byte, error) { return nil, nil }\n\n" +
				"type Sample struct {\n\tPrice Money `json:\"price\"`\n}\n",
			want: "custom MarshalJSON/MarshalText",
		},
		"embedded marshaller": {
			source: header + "type Money struct{ Cents int }\n\nfunc (m *Money) MarshalText() ([]byte, error) { return nil, nil }\n\n" +
				"type Sample struct {\n\tMoney\n}\n",
			want: "would replace the whole struct's JSON",
		},
		"type from another module": {
			source: header + "type Sample struct {\n\tLink url.URL `json:\"link\"`\n}\n",
			want:   "declare its JSON shape in typeOverrides",
		},
		"unreadable enum": {
			source: header + "type Mode string\n\nconst Fast Mode = \"fa\" + \"st\"\n\ntype Sample struct {\n\tMode Mode `json:\"mode\"`\n}\n",
			want:   "is not a literal",
		},
		"string option": {
			source: header + "type Sample struct {\n\tCount int `json:\"count,string\"`\n}\n",
			want:   `json option "string" is not supported`,
		},
		"stale non-nil entry": {
			source: header + "type Sample struct {\n\tTags []string `json:\"tags,omitempty\"`\n}\n",
			nonNil: map[string]string{"fix.Sample.Tags": "test"},
			want:   "matches no response slice or map field",
		},
		"shape differs by direction": {
			source: header + "type Shared struct {\n\tNote *string `json:\"note\"`\n}\n\n" +
				"type Sample struct {\n\tShared Shared `json:\"shared\"`\n}\n\n" +
				"type SampleInput struct {\n\tShared Shared `json:\"shared\"`\n}\n",
			want: "give the request its own Go type",
		},
	}
	for name, tc := range cases {
		t.Run(name, func(t *testing.T) {
			roots := []wirePackage{{Dir: "fix", Roots: []root{{"Sample", response}}}}
			if strings.Contains(tc.source, "SampleInput") {
				roots = fixtureRoots
			}
			_, err := generate(writeFixture(t, tc.source), roots, tc.nonNil, typeOverrides)
			if err == nil || !strings.Contains(err.Error(), tc.want) {
				t.Fatalf("want an error containing %q, got %v", tc.want, err)
			}
		})
	}
}
