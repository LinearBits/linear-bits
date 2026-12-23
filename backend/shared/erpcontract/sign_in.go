package erpcontract

import (
	"context"
	"time"
)

// The ways a LinearBits session is signed in.
const (
	SignInPassword = "password"
	SignInGoogle   = "google"
	SignInGitHub   = "github"
	SignInPhone    = "phone"
	SignInWallet   = "wallet"
)

// SignIn is how and when the member behind a call signed in to LinearBits.
// Empty fields are unknown.
type SignIn struct {
	Method string
	At     time.Time
}

type signInKey struct{}

// WithSignIn carries the caller's sign-in to the runtime methods that read a
// workspace for them outside an ERP request. A call without one is refused by a
// workspace that has sign-in rules.
func WithSignIn(ctx context.Context, in SignIn) context.Context {
	return context.WithValue(ctx, signInKey{}, in)
}

// SignInFrom is the sign-in WithSignIn put on ctx, or an unknown one.
func SignInFrom(ctx context.Context) SignIn {
	in, _ := ctx.Value(signInKey{}).(SignIn)
	return in
}
