package migrate

import "testing"

func TestRetiredMigrationVersionsAreExplicit(t *testing.T) {
	if len(retiredMigrationVersions) != 0 {
		t.Fatalf("retired migration count = %d, want 0 for clean greenfield tree", len(retiredMigrationVersions))
	}
}

func TestRetiredMigrationVersionsDoNotShadowLiveMigrations(t *testing.T) {
	versions, err := Tree(repoTree(t)).Versions()
	if err != nil {
		t.Fatal(err)
	}
	live := make(map[string]bool, len(versions))
	for _, version := range versions {
		live[version] = true
	}
	for version := range retiredMigrationVersions {
		if len(version) < 4 {
			t.Fatalf("invalid retired migration name %q", version)
		}
		if live[version] {
			t.Fatalf("retired migration %q is still in the tree", version)
		}
	}
}

func TestTreeRulesCoverTheMigrationsThatNeedThem(t *testing.T) {
	versions, err := Tree(repoTree(t)).Versions()
	if err != nil {
		t.Fatal(err)
	}
	live := make(map[string]bool, len(versions))
	for _, version := range versions {
		live[version] = true
	}
	for _, version := range []string{lifecycleVersion, platformOwnerVersion, ERPBaselineVersion} {
		if !live[version] {
			t.Fatalf("the tree rules name %s, which is not in the tree", version)
		}
	}
}
