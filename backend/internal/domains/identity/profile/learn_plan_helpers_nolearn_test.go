//go:build no_learn

package profile

import "testing"

const learnEmbedded = false

func requireLearnPlan(t testing.TB) {
	t.Helper()
	t.Skip("Learn is not compiled into this test binary (-tags no_learn)")
}
