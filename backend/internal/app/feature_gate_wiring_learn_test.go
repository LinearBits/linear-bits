//go:build !no_learn

package app

import (
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/learning/learning"
)

func TestVerifyFeatureGatesRejectsUngatedLearnHandler(t *testing.T) {
	err := (&Service{serviceLearnFields: serviceLearnFields{learning: &learning.Handler{}}}).verifyFeatureGates()
	if err == nil {
		t.Fatal("verifyFeatureGates accepted learning with nil flags field")
	}
	if !strings.Contains(err.Error(), "learning") {
		t.Fatalf("error does not name learning: %v", err)
	}
}

func TestWiringToleratesAbsentLearnMailHandlers(t *testing.T) {
	svc := ungatedService(t)
	svc.reminders = nil
	svc.reviewDigest = nil

	if err := svc.wireFeatureGates(&wiringGate{}); err != nil {
		t.Fatalf("wireFeatureGates with mail unconfigured: %v", err)
	}
}
