package config

import (
	"fmt"
	"net/url"
	"strings"
)

// OutboxWebhookTarget identifies one isolated satellite backend that receives
// durable domain events over signed POST /api/internal/v1/events/webhook calls.
type OutboxWebhookTarget struct {
	Name     string
	BaseURL  string
	Audience string
}

// Federation holds internal HTTP bridge and public app-launcher URLs linking
// Core Platform with standalone Linear Learn, Linear ERP, and Linear Jobs.
type Federation struct {
	LearnInternalURL       string
	ERPInternalURL         string
	JobsInternalURL        string
	LearnPublicURL         string
	ERPPublicURL           string
	JobsPublicURL          string
	OutboxWebhookTargets   []OutboxWebhookTarget
	OutboxWebhooksExplicit bool
}

// AnyRemoteConfigured reports whether any standalone backend bridge URL is set.
func (f Federation) AnyRemoteConfigured() bool {
	return f.LearnInternalURL != "" || f.ERPInternalURL != "" || f.JobsInternalURL != ""
}

// EffectiveWebhookTargets returns explicit OUTBOX_WEBHOOK_TARGETS if set, or
// defaults from configured *_INTERNAL_URLs unless disabled via "none".
func (f Federation) EffectiveWebhookTargets() []OutboxWebhookTarget {
	if f.OutboxWebhooksExplicit {
		return append([]OutboxWebhookTarget(nil), f.OutboxWebhookTargets...)
	}
	var out []OutboxWebhookTarget
	if f.LearnInternalURL != "" {
		out = append(out, OutboxWebhookTarget{Name: "learn", BaseURL: f.LearnInternalURL, Audience: "linear-learn"})
	}
	if f.ERPInternalURL != "" {
		out = append(out, OutboxWebhookTarget{Name: "erp", BaseURL: f.ERPInternalURL, Audience: "linear-erp"})
	}
	if f.JobsInternalURL != "" {
		out = append(out, OutboxWebhookTarget{Name: "jobs", BaseURL: f.JobsInternalURL, Audience: "linear-jobs"})
	}
	return out
}

func loadFederation(get Lookup) Federation {
	f := Federation{
		LearnInternalURL: strings.TrimRight(strings.TrimSpace(get("LEARN_INTERNAL_URL")), "/"),
		ERPInternalURL:   strings.TrimRight(strings.TrimSpace(get("ERP_INTERNAL_URL")), "/"),
		JobsInternalURL:  strings.TrimRight(strings.TrimSpace(get("JOBS_INTERNAL_URL")), "/"),
		LearnPublicURL:   strings.TrimRight(strings.TrimSpace(get("LEARN_PUBLIC_URL")), "/"),
		ERPPublicURL:     strings.TrimRight(strings.TrimSpace(get("ERP_PUBLIC_URL")), "/"),
		JobsPublicURL:    strings.TrimRight(strings.TrimSpace(get("JOBS_PUBLIC_URL")), "/"),
	}
	raw, ok := getLookup(get, "OUTBOX_WEBHOOK_TARGETS")
	if ok {
		trimmed := strings.TrimSpace(raw)
		f.OutboxWebhooksExplicit = true
		if trimmed != "" && !strings.EqualFold(trimmed, "none") && !strings.EqualFold(trimmed, "off") {
			f.OutboxWebhookTargets = parseWebhookTargets(trimmed)
		}
	}
	return f
}

func getLookup(get Lookup, name string) (string, bool) {
	v := get(name)
	return v, v != ""
}

func parseWebhookTargets(raw string) []OutboxWebhookTarget {
	var out []OutboxWebhookTarget
	seen := make(map[string]struct{})
	for _, entry := range strings.Split(raw, ",") {
		entry = strings.TrimSpace(entry)
		if entry == "" {
			continue
		}
		name, baseURL, found := strings.Cut(entry, "=")
		name = strings.ToLower(strings.TrimSpace(name))
		baseURL = strings.TrimRight(strings.TrimSpace(baseURL), "/")
		if !found || name == "" || baseURL == "" {
			continue
		}
		if _, dup := seen[name]; dup {
			continue
		}
		seen[name] = struct{}{}
		aud := "linear-" + name
		if strings.HasPrefix(name, "linear-") {
			aud = name
		}
		out = append(out, OutboxWebhookTarget{Name: name, BaseURL: baseURL, Audience: aud})
	}
	return out
}

func validateHTTPURL(envName, raw string) error {
	if raw == "" {
		return nil
	}
	u, err := url.Parse(raw)
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Host == "" {
		return fmt.Errorf("%s must be a valid http(s) URL", envName)
	}
	return nil
}
