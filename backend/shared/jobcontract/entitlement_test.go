package jobcontract

import "testing"

func TestBypassDevUnlockOnlyArmsInExplicitDevelopment(t *testing.T) {
	for _, name := range []string{"APP_ENV", "GO_ENV", "ENVIRONMENT", "RAILWAY_ENVIRONMENT_ID", "BILLING_DEV_UNLOCK", "DEV_UNLOCK_ALL"} {
		t.Setenv(name, "")
	}
	if !Bypass(ResolveOptions{IsAdmin: true}) {
		t.Fatal("staff must always bypass")
	}

	// A Railway deploy that never set APP_ENV is production all the same.
	t.Setenv("DEV_UNLOCK_ALL", "1")
	t.Setenv("RAILWAY_ENVIRONMENT_ID", "env-123")
	if Bypass(ResolveOptions{}) {
		t.Fatal("dev unlock armed on a Railway deploy")
	}
	t.Setenv("RAILWAY_ENVIRONMENT_ID", "")
	t.Setenv("APP_ENV", "prod")
	if Bypass(ResolveOptions{}) {
		t.Fatal(`dev unlock armed with APP_ENV="prod"`)
	}
	t.Setenv("APP_ENV", "")
	if Bypass(ResolveOptions{}) {
		t.Fatal("dev unlock armed without an explicit development runtime")
	}

	// The host's documented switch unlocks Jobs too, locally.
	t.Setenv("DEV_UNLOCK_ALL", "")
	t.Setenv("APP_ENV", "development")
	t.Setenv("BILLING_DEV_UNLOCK", "1")
	if !Bypass(ResolveOptions{}) {
		t.Fatal("BILLING_DEV_UNLOCK did not unlock a development runtime")
	}
}
