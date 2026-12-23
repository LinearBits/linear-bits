package learning_test

import (
	"github.com/LinearBits/linear-bits/internal/app"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learning"
)

func init() {
	learning.TestRepository = app.NewLearningRepository
	learning.TestEngine = app.NewEntitlementEngine
}
