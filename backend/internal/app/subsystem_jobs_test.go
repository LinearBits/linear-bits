package app

import (
	"errors"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
)

func TestOpenJobsSubsystemWithoutRegisteredProvider(t *testing.T) {
	restore := jobcontract.SwapProviderForTest(nil)
	defer restore()

	t.Run("auto mode degrades gracefully when no provider is compiled", func(t *testing.T) {
		b, err := openJobsSubsystem(nil, config.Config{JobsEnabledMode: "auto"}, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil)
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if b == nil || b.Mounted() {
			t.Fatalf("bridge = %+v, want unmounted bridge", b)
		}
	})

	t.Run("true mode fails closed with ErrNotCompiled", func(t *testing.T) {
		b, err := openJobsSubsystem(nil, config.Config{JobsEnabledMode: "true"}, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil)
		if !errors.Is(err, jobcontract.ErrNotCompiled) {
			t.Fatalf("err = %v, want jobcontract.ErrNotCompiled", err)
		}
		if b != nil {
			t.Fatalf("bridge = %+v, want nil", b)
		}
	})

	t.Run("false mode stays off without error", func(t *testing.T) {
		b, err := openJobsSubsystem(nil, config.Config{JobsEnabledMode: "false"}, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil)
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if b == nil || b.Mounted() {
			t.Fatalf("bridge = %+v, want unmounted bridge", b)
		}
	})
}
