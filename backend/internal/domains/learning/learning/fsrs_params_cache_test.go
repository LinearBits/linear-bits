package learning

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/padml"
)

type fsrsRetiredOptimizerProbe struct {
	stubPadMLEchoes
}

func (fsrsRetiredOptimizerProbe) OptimizeFsrs(context.Context, string, []map[string]any) (padml.FsrsParams, error) {
	panic("the scheduler must not invoke the retired optimizer")
}

func TestFsrsParamsUsesLocalDefaultsEvenWithAPadClient(t *testing.T) {
	handler := NewHandler(nil, gradeTestAuth{profile: &identitykit.Profile{ID: "learner-1"}})
	handler.ConfigurePadML(fsrsRetiredOptimizerProbe{stubPadMLEchoes{available: true}})
	response := httptest.NewRecorder()
	request := httptest.NewRequest(http.MethodGet, "/api/learning/fsrs-params", nil)
	handler.handleGetFsrsParams(response, request)

	if response.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", response.Code, response.Body.String())
	}
	var body struct {
		PolicyVersion string    `json:"policyVersion"`
		Weights       []float64 `json:"w"`
		Scope         string    `json:"scope"`
		Source        string    `json:"source"`
	}
	if err := json.Unmarshal(response.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if body.PolicyVersion != FsrsParamsPolicyVersion || body.Weights != nil || body.Scope != "default" || body.Source != "local-defaults" {
		t.Fatalf("expected local scheduler defaults, got %+v", body)
	}
}
