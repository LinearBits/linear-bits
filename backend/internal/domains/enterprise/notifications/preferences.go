package notifications

import (
	"errors"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"
)

func normalizePreference(pref Preference) Preference {
	pref.Workspace = strings.ToLower(strings.TrimSpace(pref.Workspace))
	if pref.Workspace == "" {
		pref.Workspace = "all"
	}
	pref.Event = strings.TrimSpace(pref.Event)
	pref.Channel = strings.ToLower(strings.TrimSpace(pref.Channel))
	if pref.Channel == "" {
		pref.Channel = "in_app"
	}
	pref.Cadence = strings.ToLower(strings.TrimSpace(pref.Cadence))
	if pref.Cadence == "" {
		pref.Cadence = "immediate"
	}
	pref.Timezone = strings.TrimSpace(pref.Timezone)
	if pref.Timezone == "" {
		pref.Timezone = "UTC"
	}
	return pref
}

func preparePreference(pref Preference) (Preference, error) {
	pref = normalizePreference(pref)
	switch pref.Workspace {
	case "candidate", "personal", "organization", "all":
	default:
		return Preference{}, errors.New("invalid workspace")
	}
	if pref.Event == "" || len(pref.Event) > 80 || !utf8.ValidString(pref.Event) || strings.IndexFunc(pref.Event, unicode.IsControl) >= 0 {
		return Preference{}, errors.New("invalid event")
	}
	switch pref.Channel {
	case "in_app", "email", "web_push":
	default:
		return Preference{}, errors.New("invalid channel")
	}
	switch pref.Cadence {
	case "immediate", "daily", "weekly", "off":
	default:
		return Preference{}, errors.New("invalid cadence")
	}
	// The email outbox schedules every candidate-workspace send in this zone;
	// a name LoadLocation refuses made each later enqueue for the user fail.
	if len(pref.Timezone) > 64 || pref.Timezone == "Local" {
		return Preference{}, errors.New("invalid timezone")
	}
	if _, err := time.LoadLocation(pref.Timezone); err != nil {
		return Preference{}, errors.New("invalid timezone")
	}
	return pref, nil
}
