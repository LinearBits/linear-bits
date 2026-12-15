package admin

import (
	"encoding/json"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/billing"
	"github.com/LinearBits/linear-bits/internal/platform/freeaccess"
)

// requiredJSONKeys marshals v and fails the test for any key in keys that is
// absent from the encoded object — not merely null or zero-valued, which a
// legitimate empty state can be, but structurally missing, which only a
// stray `omitempty` (or a rewritten literal map) produces.
func requiredJSONKeys(t *testing.T, v any, keys ...string) {
	t.Helper()
	encoded, err := json.Marshal(v)
	if err != nil {
		t.Fatalf("marshal %T: %v", v, err)
	}
	var decoded map[string]json.RawMessage
	if err := json.Unmarshal(encoded, &decoded); err != nil {
		t.Fatalf("unmarshal %T into map: %v", v, err)
	}
	for _, key := range keys {
		if _, ok := decoded[key]; !ok {
			t.Errorf("%T JSON is missing required key %q on a zero value — Learn's admin "+
				"console treats an absent key as a dropped response, not a legitimate "+
				"empty one, so this key must never gain `omitempty`", v, key)
		}
	}
}

// A cleared console role must read as `admin_role: ""`, not as the key
// missing — the two look identical to a naive null-coalescing read,
// and the console then reseeds and re-saves an empty role over a real one.
// See Learn infra flaw audit item 193.
func TestAdminUserDetailAlwaysCarriesAdminRoleKey(t *testing.T) {
	requiredJSONKeys(t, adminUserDetail{}, "admin_role")
}

// The curated free-practice set is off (or empty) far more often than it is
// on, so a zero-value response is the common case, not an edge case. See
// Learn infra flaw audit items 132 and 199.
func TestFreeSetViewAlwaysCarriesSettingsAndItemIDsKeys(t *testing.T) {
	requiredJSONKeys(t, freeSetView{Settings: freeaccess.Settings{}}, "settings", "itemIds")
}

// `current_period_end` is legitimately null for a free account, so the
// console needs the key itself, not just a truthy value, to tell that state
// apart from a dropped response. See Learn infra flaw audit item 195.
func TestBillingStateAlwaysCarriesCurrentPeriodEndKey(t *testing.T) {
	requiredJSONKeys(t, billing.BillingState{}, "current_period_end")
}

// A brand new plan template has no items yet, so `items: []` is the normal
// first save — the console must still be able to tell that apart from a
// truncated response, or it reseeds a blank draft and reports the write
// hidden while it already landed. See Learn infra flaw audit items 201 and 202.
func TestAdminPlanTemplateAlwaysCarriesItemsKey(t *testing.T) {
	requiredJSONKeys(t, adminPlanTemplate{}, "items")
}

// A paused schedule with no recipients is a normal, valid state — the panel
// needs `enabled` and `recipients` present (not just non-empty) to avoid
// reading a dropped response as "paused" or crashing on `recipients.map`.
// See Learn infra flaw audit items 188 and 190.
func TestPlatformReportViewAlwaysCarriesEnabledAndRecipientsKeys(t *testing.T) {
	requiredJSONKeys(t, platformReportView{}, "enabled", "recipients")
}
