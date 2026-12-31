//go:build no_learn

package app

import "github.com/LinearBits/linear-bits/internal/platform/featureflags"

const learnBuilt = false

func initConsoleLearnHandlers(_ *Service, _ *accessTestAuth, _ featureflags.Gate) {}
