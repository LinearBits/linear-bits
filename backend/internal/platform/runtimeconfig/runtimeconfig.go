// Package runtimeconfig defines operator-editable site branding and operational
// limits stored under platform.site_config (key = 'siteLayout').
//
// Defaults here mirror the historical compile-time constants so an empty or
// unreadable site_config row behaves identically to a fresh deployment.
// Operational limits are validated against hard safety bounds and are never
// projected into the public GET /api/config/site payload.
package runtimeconfig

import (
	"context"
	"encoding/json"
	"fmt"
	"math"
	mailaddress "net/mail"
	"strings"
)

const (
	// BrandKey is the siteLayout field holding public operator identity overrides.
	BrandKey = "brand"
	// LimitsKey is the admin-only siteLayout field holding operational limit overrides.
	LimitsKey = "limits"
)

// Brand holds optional public branding overrides served on GET /api/config/site.
type Brand struct {
	ContactEmail string `json:"contactEmail,omitempty"`
	AuthorName   string `json:"authorName,omitempty"`
}

// Limits holds operator-tunable operational ceilings. Each field stays strictly
// within its LimitDef min/max range.
type Limits struct {
	GamesMatchSubmitsPerHour        int `json:"gamesMatchSubmitsPerHour"`
	GamesMatchResultsPerDay         int `json:"gamesMatchResultsPerDay"`
	CanvasMaxPerProfile             int `json:"canvasMaxPerProfile"`
	ProblemCanvasMaxPerProfile      int `json:"problemCanvasMaxPerProfile"`
	InterviewMaxPendingJoinRequests int `json:"interviewMaxPendingJoinRequests"`
	InterviewMaxRosterRows          int `json:"interviewMaxRosterRows"`
	CompInvitationTTLDays           int `json:"compInvitationTTLDays"`
	TemplateTestSendIntervalSeconds int `json:"templateTestSendIntervalSeconds"`
	PlatformReportMaxRecipients     int `json:"platformReportMaxRecipients"`
}

// LimitDef describes one tunable limit for both validation and the admin UI.
type LimitDef struct {
	Key         string `json:"key"`
	Group       string `json:"group"`
	Label       string `json:"label"`
	Description string `json:"description"`
	Unit        string `json:"unit"`
	Default     int    `json:"default"`
	Min         int    `json:"min"`
	Max         int    `json:"max"`
	apply       func(*Limits, int)
	read        func(Limits) int
}

var limitDefs = []LimitDef{
	{
		Key:         "gamesMatchSubmitsPerHour",
		Group:       "Games",
		Label:       "Match submissions per hour",
		Description: "Per-profile hourly cap on submitted match results.",
		Unit:        "per hour",
		Default:     60,
		Min:         1,
		Max:         10_000,
		apply:       func(l *Limits, v int) { l.GamesMatchSubmitsPerHour = v },
		read:        func(l Limits) int { return l.GamesMatchSubmitsPerHour },
	},
	{
		Key:         "gamesMatchResultsPerDay",
		Group:       "Games",
		Label:       "Rated match results per day",
		Description: "Per-profile 24-hour cap on rated results that grant XP and rating.",
		Unit:        "per day",
		Default:     100,
		Min:         1,
		Max:         10_000,
		apply:       func(l *Limits, v int) { l.GamesMatchResultsPerDay = v },
		read:        func(l Limits) int { return l.GamesMatchResultsPerDay },
	},
	{
		Key:         "canvasMaxPerProfile",
		Group:       "Canvases",
		Label:       "Workspace canvases per account",
		Description: "Maximum saved workspace canvases per account, including archived ones.",
		Unit:        "canvases",
		Default:     500,
		Min:         1,
		Max:         50_000,
		apply:       func(l *Limits, v int) { l.CanvasMaxPerProfile = v },
		read:        func(l Limits) int { return l.CanvasMaxPerProfile },
	},
	{
		Key:         "problemCanvasMaxPerProfile",
		Group:       "Canvases",
		Label:       "Study canvases per account",
		Description: "Maximum problem study canvases per account.",
		Unit:        "canvases",
		Default:     1000,
		Min:         1,
		Max:         50_000,
		apply:       func(l *Limits, v int) { l.ProblemCanvasMaxPerProfile = v },
		read:        func(l Limits) int { return l.ProblemCanvasMaxPerProfile },
	},
	{
		Key:         "interviewMaxPendingJoinRequests",
		Group:       "Interviews",
		Label:       "Waiting room capacity",
		Description: "Maximum pending guest join requests held per interview session.",
		Unit:        "guests",
		Default:     50,
		Min:         1,
		Max:         500,
		apply:       func(l *Limits, v int) { l.InterviewMaxPendingJoinRequests = v },
		read:        func(l Limits) int { return l.InterviewMaxPendingJoinRequests },
	},
	{
		Key:         "interviewMaxRosterRows",
		Group:       "Interviews",
		Label:       "Host roster page cap",
		Description: "Maximum participant rows returned to the host roster console.",
		Unit:        "rows",
		Default:     100,
		Min:         1,
		Max:         1_000,
		apply:       func(l *Limits, v int) { l.InterviewMaxRosterRows = v },
		read:        func(l Limits) int { return l.InterviewMaxRosterRows },
	},
	{
		Key:         "compInvitationTTLDays",
		Group:       "Admin",
		Label:       "Comp invitation expiry",
		Description: "Days an unclaimed complimentary subscription invitation stays valid.",
		Unit:        "days",
		Default:     30,
		Min:         1,
		Max:         365,
		apply:       func(l *Limits, v int) { l.CompInvitationTTLDays = v },
		read:        func(l Limits) int { return l.CompInvitationTTLDays },
	},
	{
		Key:         "templateTestSendIntervalSeconds",
		Group:       "Admin",
		Label:       "Template test-send cooldown",
		Description: "Minimum seconds between operator email template test sends.",
		Unit:        "seconds",
		Default:     15,
		Min:         1,
		Max:         300,
		apply:       func(l *Limits, v int) { l.TemplateTestSendIntervalSeconds = v },
		read:        func(l Limits) int { return l.TemplateTestSendIntervalSeconds },
	},
	{
		Key:         "platformReportMaxRecipients",
		Group:       "Admin",
		Label:       "Daily report recipient cap",
		Description: "Maximum email addresses allowed on the daily system report.",
		Unit:        "recipients",
		Default:     20,
		Min:         1,
		Max:         200,
		apply:       func(l *Limits, v int) { l.PlatformReportMaxRecipients = v },
		read:        func(l Limits) int { return l.PlatformReportMaxRecipients },
	},
}

// LimitDefs returns a copy of the tunable limit metadata for the admin console.
func LimitDefs() []LimitDef {
	out := make([]LimitDef, len(limitDefs))
	copy(out, limitDefs)
	return out
}

// DefaultLimits returns the built-in operational ceilings.
func DefaultLimits() Limits {
	var l Limits
	for _, d := range limitDefs {
		d.apply(&l, d.Default)
	}
	return l
}

// LimitsFunc reads live operational limits for a request context.
type LimitsFunc func(ctx context.Context) Limits

func findLimitDef(key string) (LimitDef, bool) {
	for _, d := range limitDefs {
		if d.Key == key {
			return d, true
		}
	}
	return LimitDef{}, false
}

// parseStrictInt reads an integer value stored in a decoded JSON map or raw number.
func parseStrictInt(raw any) (int, bool) {
	switch v := raw.(type) {
	case float64:
		if math.IsNaN(v) || math.IsInf(v, 0) || math.Trunc(v) != v {
			return 0, false
		}
		if v < math.MinInt32 || v > math.MaxInt32 {
			return 0, false
		}
		return int(v), true
	case json.Number:
		n, err := v.Int64()
		if err != nil || n < math.MinInt32 || n > math.MaxInt32 {
			return 0, false
		}
		return int(n), true
	case int:
		return v, true
	case int64:
		if v < math.MinInt32 || v > math.MaxInt32 {
			return 0, false
		}
		return int(v), true
	default:
		return 0, false
	}
}

// EffectiveLimits overlays valid stored overrides from siteLayout onto DefaultLimits.
// Unusable or out-of-range stored values fall back to the default for that field.
func EffectiveLimits(cfg map[string]any) Limits {
	out := DefaultLimits()
	raw, ok := cfg[LimitsKey].(map[string]any)
	if !ok {
		return out
	}
	for _, d := range limitDefs {
		v, ok := raw[d.Key]
		if !ok {
			continue
		}
		n, ok := parseStrictInt(v)
		if !ok || n < d.Min || n > d.Max {
			continue
		}
		d.apply(&out, n)
	}
	return out
}

// ValidateLimitsPatch validates a PATCH/PUT limits object against LimitDefs.
func ValidateLimitsPatch(value any) error {
	obj, ok := value.(map[string]any)
	if !ok {
		return fmt.Errorf("limits must be an object")
	}
	for key, raw := range obj {
		def, known := findLimitDef(key)
		if !known {
			return fmt.Errorf("unknown limits field %q", key)
		}
		n, ok := parseStrictInt(raw)
		if !ok {
			return fmt.Errorf("limits.%s must be an integer", key)
		}
		if n < def.Min || n > def.Max {
			return fmt.Errorf("limits.%s must be between %d and %d", key, def.Min, def.Max)
		}
	}
	return nil
}

// EffectiveBrand projects the valid public branding fields from siteLayout.
func EffectiveBrand(cfg map[string]any) Brand {
	raw, ok := cfg[BrandKey].(map[string]any)
	if !ok {
		return Brand{}
	}
	var out Brand
	if email, ok := raw["contactEmail"].(string); ok {
		email = strings.TrimSpace(email)
		if validPlainEmail(email) {
			out.ContactEmail = email
		}
	}
	if author, ok := raw["authorName"].(string); ok {
		author = strings.TrimSpace(author)
		if author != "" && len([]rune(author)) <= 120 {
			out.AuthorName = author
		}
	}
	return out
}

func validPlainEmail(value string) bool {
	if value == "" || len(value) > 254 || strings.ContainsAny(value, "\r\n") {
		return false
	}
	parsed, err := mailaddress.ParseAddress(value)
	return err == nil && strings.EqualFold(parsed.Address, value)
}

// ValidateBrandPatch validates a brand override object in siteLayout.
// Empty strings clear the override so the deployment falls back to its build/env operator.
func ValidateBrandPatch(value any) error {
	obj, ok := value.(map[string]any)
	if !ok {
		return fmt.Errorf("brand must be an object")
	}
	for key, raw := range obj {
		switch key {
		case "contactEmail":
			email, ok := raw.(string)
			if !ok {
				return fmt.Errorf("brand.contactEmail must be a string")
			}
			email = strings.TrimSpace(email)
			if email != "" && !validPlainEmail(email) {
				return fmt.Errorf("brand.contactEmail must be a plain email address")
			}
		case "authorName":
			author, ok := raw.(string)
			if !ok || len([]rune(strings.TrimSpace(author))) > 120 {
				return fmt.Errorf("brand.authorName must be a string of at most 120 characters")
			}
		default:
			return fmt.Errorf("unknown brand field %q", key)
		}
	}
	return nil
}

// PublicBrandMap returns the allow-listed public brand projection, or nil when empty.
func PublicBrandMap(cfg map[string]any) map[string]string {
	b := EffectiveBrand(cfg)
	out := map[string]string{}
	if b.ContactEmail != "" {
		out["contactEmail"] = b.ContactEmail
	}
	if b.AuthorName != "" {
		out["authorName"] = b.AuthorName
	}
	if len(out) == 0 {
		return nil
	}
	return out
}
