//go:build integration

package people_test

import (
	"github.com/LinearBits/linear-bits/internal/app"
	"github.com/LinearBits/linear-bits/internal/domains/identity/people"
)

func init() { people.TestDirectory = app.NewPeopleDirectory }
