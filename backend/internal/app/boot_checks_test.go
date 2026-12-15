package app

import (
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/learning/learning"
	"github.com/LinearBits/linear-bits/internal/platform/config"
)

type runCeilingState bool

func (s runCeilingState) RunCeilingArmed() bool { return bool(s) }

func TestRequireRunCeilingRefusesProductionWithoutStore(t *testing.T) {
	for _, name := range []string{"GO_ENV", "ENVIRONMENT", "RAILWAY_ENVIRONMENT_ID"} {
		t.Setenv(name, "")
	}
	t.Setenv("APP_ENV", "production")
	if err := requireRunCeiling(config.Load(), runCeilingState(false)); err == nil {
		t.Fatal("production boot without a run-mint store must fail")
	}
	if err := requireRunCeiling(config.Load(), runCeilingState(true)); err != nil {
		t.Fatalf("armed run ceiling refused: %v", err)
	}
	t.Setenv("APP_ENV", "development")
	if err := requireRunCeiling(config.Load(), runCeilingState(false)); err != nil {
		t.Fatalf("development boot refused: %v", err)
	}
}

func TestRunCeilingArmedFollowsTheStore(t *testing.T) {
	h := &learning.Handler{}
	if h.RunCeilingArmed() {
		t.Fatal("a handler with no store reports armed")
	}
	h.ConfigureRunCeiling(learning.NewRunMintStore(nil), 0, 0)
	if !h.RunCeilingArmed() {
		t.Fatal("a configured store reports unarmed")
	}
}
