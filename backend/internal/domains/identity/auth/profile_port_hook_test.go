//go:build integration

package auth

// testProfileAuth is the server's profile port. internal/app builds it and
// imports this package, so the external test package fills it in before any
// test runs.
var testProfileAuth ProfileAuthPort

func SetTestProfileAuth(port ProfileAuthPort) { testProfileAuth = port }
