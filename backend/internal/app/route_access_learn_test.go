//go:build !no_learn

package app

import (
	"github.com/LinearBits/linear-bits/internal/domains/learning/credential"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learning"
	"github.com/LinearBits/linear-bits/internal/domains/learning/techskills"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
)

const learnBuilt = true

func initConsoleLearnHandlers(svc *Service, auth *accessTestAuth, flags featureflags.Gate) {
	svc.learning = learning.NewHandler(nil, auth, learning.WithFeatureGate(flags))
	svc.credential = credential.NewHandler(nil, auth, credential.WithFeatureGate(flags))
	svc.techskills = techskills.NewHandler(nil, auth, techskills.WithFeatureGate(flags))
}
