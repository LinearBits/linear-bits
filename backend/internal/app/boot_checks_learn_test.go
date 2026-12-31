//go:build !no_learn

package app

import (
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/learning/learning"
)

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
