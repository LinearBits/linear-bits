//go:build integration

package auth_test

import (
	"github.com/LinearBits/linear-bits/internal/app"
	"github.com/LinearBits/linear-bits/internal/domains/identity/auth"
)

func init() { auth.SetTestProfileAuth(app.ProfileAuthAdapter{}) }
