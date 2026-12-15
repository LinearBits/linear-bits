// Package identitykit is the signed-in member as every domain sees it: the
// Profile principal and its staff roles and module grants, the Authenticator
// that resolves it from a request, the session cookie name, and the sentinel
// errors and display-name rules auth and admin share. It holds no storage;
// domains/identity/profile owns the profiles rows and domains/identity/auth
// the sign-in flows. Keeping the principal here lets any domain take a
// *identitykit.Profile without importing the identity domain.
package identitykit
