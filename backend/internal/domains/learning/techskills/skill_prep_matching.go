package techskills

import (
	"encoding/json"
	"fmt"
	"strings"
	"unicode/utf8"
)

// Short or ambiguous English words that should only be inferred from free text
// when explicitly declared in the candidate's skills/tags or written with an
// unambiguous alias (e.g. "golang").
var ambiguousFreeTextSkillKeys = map[string]bool{
	"c":     true,
	"r":     true,
	"go":    true,
	"rest":  true,
	"state": true,
	"flow":  true,
	"spark": true,
	"act":   true,
	"make":  true,
	"less":  true,
	"chef":  true,
	"salt":  true,
	"helm":  true,
}

// flexibleResumeMapping decodes both Jobs resume mappings (where skills is an
// array of {name, category, tags} objects) and Learn resume mappings (where
// skills is []string and skillCategories is [{category, skills}]).
type flexibleResumeMapping struct {
	Headline        string          `json:"headline"`
	Summary         string          `json:"summary"`
	SkillsRaw       json.RawMessage `json:"skills"`
	SkillCategories []struct {
		Category string   `json:"category"`
		Skills   []string `json:"skills"`
	} `json:"skillCategories"`
	Experience []struct {
		Company    string   `json:"company"`
		Role       string   `json:"role"`
		Highlights []string `json:"highlights"`
		Bullets    []struct {
			Text string   `json:"text"`
			Tags []string `json:"tags"`
		} `json:"bullets"`
	} `json:"experience"`
	Projects []struct {
		Name         string   `json:"name"`
		Description  string   `json:"description"`
		Technologies []string `json:"technologies"`
		Tags         []string `json:"tags"`
		Bullets      []struct {
			Text string   `json:"text"`
			Tags []string `json:"tags"`
		} `json:"bullets"`
	} `json:"projects"`
}

type declaredSkillRow struct {
	Name     string
	Category string
	Tags     []string
}

func parseFlexibleSkills(raw json.RawMessage) []declaredSkillRow {
	if len(raw) == 0 {
		return nil
	}
	var objList []struct {
		Name     string   `json:"name"`
		Category string   `json:"category"`
		Tags     []string `json:"tags"`
	}
	if err := json.Unmarshal(raw, &objList); err == nil {
		out := make([]declaredSkillRow, 0, len(objList))
		for _, item := range objList {
			name := strings.TrimSpace(item.Name)
			if name == "" {
				continue
			}
			out = append(out, declaredSkillRow{
				Name:     name,
				Category: strings.TrimSpace(item.Category),
				Tags:     item.Tags,
			})
		}
		return out
	}
	var strList []string
	if err := json.Unmarshal(raw, &strList); err == nil {
		out := make([]declaredSkillRow, 0, len(strList))
		for _, s := range strList {
			name := strings.TrimSpace(s)
			if name != "" {
				out = append(out, declaredSkillRow{Name: name})
			}
		}
		return out
	}
	return nil
}

type textSkillHit struct {
	skill       *Skill
	matchedText string
}

func matchSkillNameOrPhrase(snap *catalogSnapshot, raw string) *Skill {
	if snap == nil {
		return nil
	}
	key := strings.ToLower(strings.TrimSpace(raw))
	if key == "" {
		return nil
	}
	if sk := snap.full.lookup[key]; sk != nil {
		return sk
	}
	// Strip parenthetical version/notes e.g. "PostgreSQL (15)" or "React.js 18".
	if idx := strings.IndexByte(key, '('); idx > 0 {
		trimmed := strings.TrimSpace(key[:idx])
		if sk := snap.full.lookup[trimmed]; sk != nil {
			return sk
		}
	}
	return nil
}

func skillTokenSeparator(r rune) bool {
	switch {
	case 'a' <= r && r <= 'z', 'A' <= r && r <= 'Z', '0' <= r && r <= '9':
		return false
	case r == '+', r == '#', r == '.', r == '/', r == '-':
		return false
	default:
		// Long s and the Kelvin sign also match the case-insensitive ASCII letter class.
		return r != 'ſ' && r != 'K'
	}
}

func scanTextForSkills(snap *catalogSnapshot, text string, declaredIDs map[string]bool) []textSkillHit {
	if snap == nil || strings.TrimSpace(text) == "" {
		return nil
	}
	type tokenSpan struct {
		raw   string
		lower string
	}
	tokens := make([]tokenSpan, 0, min(len(text)/6+1, 512))
	for field := range strings.FieldsFuncSeq(text, skillTokenSeparator) {
		raw := strings.Trim(field, ".-/")
		if raw == "" {
			continue
		}
		tokens = append(tokens, tokenSpan{
			raw:   raw,
			lower: strings.ToLower(raw),
		})
	}

	var hits []textSkillHit
	seenSkill := make(map[string]bool)

	for i := 0; i < len(tokens); i++ {
		// Check 3-gram, 2-gram, then 1-gram.
		var matched *Skill
		var matchedRaw string
		var consumed int
		for width := min(3, len(tokens)-i); width >= 1; width-- {
			var candidate string
			switch width {
			case 3:
				candidate = tokens[i].lower + " " + tokens[i+1].lower + " " + tokens[i+2].lower
			case 2:
				candidate = tokens[i].lower + " " + tokens[i+1].lower
			default:
				candidate = tokens[i].lower
			}
			sk := snap.full.lookup[candidate]
			if sk == nil {
				continue
			}
			if width == 1 && ambiguousFreeTextSkillKeys[candidate] {
				// Allow ambiguous 1-word keys like "go" or "rest" only if:
				// - the skill is already declared in the resume's skills list AND capitalized in text, or
				// - the raw token is all-caps/CamelCase mid-sentence and declared.
				rawTok := tokens[i].raw
				isCapitalized := len(rawTok) > 0 && rawTok[0] >= 'A' && rawTok[0] <= 'Z'
				if !declaredIDs[sk.ID] || !isCapitalized {
					continue
				}
			}
			matched = sk
			switch width {
			case 3:
				matchedRaw = tokens[i].raw + " " + tokens[i+1].raw + " " + tokens[i+2].raw
			case 2:
				matchedRaw = tokens[i].raw + " " + tokens[i+1].raw
			default:
				matchedRaw = tokens[i].raw
			}
			consumed = width
			break
		}
		if matched != nil {
			if !seenSkill[matched.ID] {
				seenSkill[matched.ID] = true
				hits = append(hits, textSkillHit{
					skill:       matched,
					matchedText: matchedRaw,
				})
			}
			if consumed > 1 {
				i += consumed - 1
			}
		}
	}
	return hits
}

func isGenericCategory(cat string) bool {
	switch strings.ToLower(strings.TrimSpace(cat)) {
	case "", "parsed", "general", "other", "skill", "skills":
		return true
	default:
		return false
	}
}

func formatSkillListingSnippet(name, category string) string {
	if category != "" && !isGenericCategory(category) {
		return fmt.Sprintf("Listed in Resume Skills (%s): %s", category, name)
	}
	return fmt.Sprintf("Listed in Resume Skills: %s", name)
}

func hasRichEvidence(evs []ResumeSkillEvidence) bool {
	for _, ev := range evs {
		if ev.Source == "experience" || ev.Source == "project" {
			return true
		}
	}
	return false
}

func truncateRunesClean(s string, maxRunes int) string {
	s = strings.TrimSpace(s)
	if utf8.RuneCountInString(s) <= maxRunes {
		return s
	}
	runes := []rune(s)
	return strings.TrimSpace(string(runes[:maxRunes])) + "…"
}
