package learning

import (
	"encoding/json"
	"net/http"
	"testing"
)

func TestTokenSpendConfirmedPriceHTTPContract(t *testing.T) {
	for _, tc := range []struct {
		name       string
		body       string
		priced     bool
		wantStatus int
		wantCost   int
	}{
		{name: "unlimited effective zero", body: `{"action_key":"dojo_session","target_id":"vim","expected_cost":0}`, priced: true, wantStatus: http.StatusOK, wantCost: 5},
		{name: "unlimited stale quote", body: `{"action_key":"dojo_session","target_id":"vim","expected_cost":5}`, priced: true, wantStatus: http.StatusConflict, wantCost: 0},
		{name: "legacy omitted quote", body: `{"action_key":"dojo_session","target_id":"vim"}`, priced: true, wantStatus: http.StatusOK, wantCost: 5},
		{name: "missing action remains unavailable", body: `{"action_key":"dojo_session","target_id":"vim","expected_cost":0}`, wantStatus: http.StatusNotFound},
		{name: "negative quote", body: `{"action_key":"dojo_session","target_id":"vim","expected_cost":-1}`, priced: true, wantStatus: http.StatusBadRequest},
		{name: "fractional quote", body: `{"action_key":"dojo_session","target_id":"vim","expected_cost":0.5}`, priced: true, wantStatus: http.StatusBadRequest},
		{name: "string quote", body: `{"action_key":"dojo_session","target_id":"vim","expected_cost":"0"}`, priced: true, wantStatus: http.StatusBadRequest},
	} {
		t.Run(tc.name, func(t *testing.T) {
			engine := tokensEngine()
			if tc.priced {
				engine = tokensPricedEngine()
			}
			rec := doTokens(t, proAuth(), engine, http.MethodPost, "/api/learning/tokens/spend", tc.body)
			if rec.Code != tc.wantStatus {
				t.Fatalf("status=%d want=%d body=%s", rec.Code, tc.wantStatus, rec.Body.String())
			}
			if tc.wantStatus != http.StatusOK && tc.wantStatus != http.StatusConflict {
				return
			}
			var body struct {
				Cost      int    `json:"cost"`
				Error     string `json:"error"`
				Unlimited bool   `json:"unlimited"`
			}
			if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
				t.Fatal(err)
			}
			if body.Cost != tc.wantCost {
				t.Fatalf("cost=%d want=%d", body.Cost, tc.wantCost)
			}
			if tc.wantStatus == http.StatusConflict && body.Error != "token price changed" {
				t.Fatalf("conflict error=%q", body.Error)
			}
			if tc.wantStatus == http.StatusOK && !body.Unlimited {
				t.Fatal("expected unlimited result without a ledger")
			}
		})
	}
}
