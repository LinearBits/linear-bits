// Package entitlementkit is the entitlement vocabulary other domains share:
// the flag, meter and token keys, and the UnlockHint a paywalled response
// carries. The engine that resolves and spends them is
// internal/domains/commerce/entitlement; a domain that only names a key or
// returns a hint imports this package instead of commerce.
package entitlementkit
