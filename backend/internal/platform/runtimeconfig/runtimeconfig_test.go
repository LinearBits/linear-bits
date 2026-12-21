package runtimeconfig

import (
	"context"
	"database/sql"
	"testing"
)

func TestReaderCachesAndInvalidatesOwnerValues(t *testing.T) {
	calls := 0
	reader := NewReader(func(context.Context) ([]byte, error) {
		calls++
		if calls == 1 {
			return nil, sql.ErrNoRows
		}
		return []byte(`{"limits":{"gamesMatchSubmitsPerHour":120}}`), nil
	})
	ctx := context.Background()
	if got := reader.Limits(ctx); got != DefaultLimits() {
		t.Fatalf("missing site layout = %+v, want defaults", got)
	}
	if got := reader.Limits(ctx); got != DefaultLimits() || calls != 1 {
		t.Fatalf("cached defaults = %+v, reads = %d", got, calls)
	}
	reader.Invalidate()
	if got := reader.Limits(ctx); got.GamesMatchSubmitsPerHour != 120 || calls != 2 {
		t.Fatalf("refreshed limits = %+v, reads = %d", got, calls)
	}
}

func TestEffectiveLimitsAndValidation(t *testing.T) {
	defaults := DefaultLimits()
	if got := EffectiveLimits(nil); got != defaults {
		t.Fatalf("nil cfg = %+v, want defaults %+v", got, defaults)
	}
	got := EffectiveLimits(map[string]any{
		LimitsKey: map[string]any{
			"gamesMatchSubmitsPerHour": float64(120),
			"canvasMaxPerProfile":      float64(999_999), // out of range -> fallback
			"compInvitationTTLDays":    "bad",            // wrong type -> fallback
		},
	})
	if got.GamesMatchSubmitsPerHour != 120 {
		t.Fatalf("gamesMatchSubmitsPerHour = %d, want 120", got.GamesMatchSubmitsPerHour)
	}
	if got.CanvasMaxPerProfile != defaults.CanvasMaxPerProfile {
		t.Fatalf("out-of-range canvasMaxPerProfile = %d, want default %d", got.CanvasMaxPerProfile, defaults.CanvasMaxPerProfile)
	}
	if got.CompInvitationTTLDays != defaults.CompInvitationTTLDays {
		t.Fatalf("bad compInvitationTTLDays = %d, want default %d", got.CompInvitationTTLDays, defaults.CompInvitationTTLDays)
	}

	if err := ValidateLimitsPatch(map[string]any{"gamesMatchResultsPerDay": float64(250)}); err != nil {
		t.Fatalf("valid patch rejected: %v", err)
	}
	for _, bad := range []any{
		"nope",
		map[string]any{"unknownKey": float64(1)},
		map[string]any{"gamesMatchSubmitsPerHour": float64(1.5)},
		map[string]any{"gamesMatchSubmitsPerHour": float64(0)},
		map[string]any{"templateTestSendIntervalSeconds": float64(999)},
	} {
		if err := ValidateLimitsPatch(bad); err == nil {
			t.Fatalf("accepted invalid limits patch %#v", bad)
		}
	}
}

func TestBrandValidationAndProjection(t *testing.T) {
	if m := PublicBrandMap(map[string]any{}); m != nil {
		t.Fatalf("empty brand should omit key, got %v", m)
	}
	if err := ValidateBrandPatch(map[string]any{"contactEmail": "support@acme.example", "authorName": "Ada"}); err != nil {
		t.Fatalf("valid brand rejected: %v", err)
	}
	if err := ValidateBrandPatch(map[string]any{"contactEmail": "", "authorName": ""}); err != nil {
		t.Fatalf("clearing brand rejected: %v", err)
	}
	for _, bad := range []any{
		"nope",
		map[string]any{"unknown": "x"},
		map[string]any{"contactEmail": "Ada <ada@example.com>"},
		map[string]any{"contactEmail": "not-an-email"},
	} {
		if err := ValidateBrandPatch(bad); err == nil {
			t.Fatalf("accepted invalid brand patch %#v", bad)
		}
	}
	got := PublicBrandMap(map[string]any{
		BrandKey: map[string]any{
			"contactEmail": " support@acme.example ",
			"authorName":   " Ada ",
			"privateNote":  "must-not-leak",
		},
	})
	if got["contactEmail"] != "support@acme.example" || got["authorName"] != "Ada" || len(got) != 2 {
		t.Fatalf("unexpected public brand map: %v", got)
	}
}
