package feedback

import (
	"regexp"
	"strings"
)

const (
	maxTargetIDLen    = 160
	maxTargetLabelLen = 200
	maxTags           = 12
	maxTagLen         = 32
	maxCSATComment    = 1000
)

// targetTypePattern mirrors migration 302's CHECK on target_type.
var targetTypePattern = regexp.MustCompile(`^[a-z][a-z0-9_-]{0,31}$`)

// normalizeTarget returns a clean target or nil. Like the screenshot, a bad
// target never fails the submission: the words are the report, and "about
// what" is a convenience for triage.
func normalizeTarget(in *TargetInput) *TargetInput {
	if in == nil {
		return nil
	}
	typ := strings.ToLower(strings.TrimSpace(in.Type))
	id := stripControl(strings.TrimSpace(clip(in.ID, maxTargetIDLen)))
	if !targetTypePattern.MatchString(typ) || id == "" {
		return nil
	}
	return &TargetInput{
		Type:  typ,
		ID:    id,
		Label: singleLine(stripControl(clip(in.Label, maxTargetLabelLen))),
	}
}

var tagUnsafe = regexp.MustCompile(`[^a-z0-9]+`)

// normalizeTags slugs, dedupes and caps an operator tag set, keeping order.
// "Copy / Wording" and "copy-wording" are the same tag.
func normalizeTags(in []string) []string {
	out := make([]string, 0, len(in))
	seen := map[string]bool{}
	for _, raw := range in {
		t := strings.Trim(tagUnsafe.ReplaceAllString(strings.ToLower(strings.TrimSpace(raw)), "-"), "-")
		t = strings.Trim(clip(t, maxTagLen), "-")
		if t == "" || seen[t] {
			continue
		}
		seen[t] = true
		out = append(out, t)
		if len(out) == maxTags {
			break
		}
	}
	return out
}
