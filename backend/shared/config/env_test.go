package config

import "testing"

func TestEnabled(t *testing.T) {
	t.Setenv("TEST_ENV_FLAG", "true")
	if !Enabled("TEST_ENV_FLAG") {
		t.Fatal("expected true")
	}
	t.Setenv("TEST_ENV_FLAG", "1")
	if !Enabled("TEST_ENV_FLAG") {
		t.Fatal("expected 1")
	}
	t.Setenv("TEST_ENV_FLAG", "false")
	if Enabled("TEST_ENV_FLAG") {
		t.Fatal("expected false for false")
	}
	t.Setenv("TEST_ENV_FLAG", "")
	if Enabled("TEST_ENV_FLAG") {
		t.Fatal("expected false for empty")
	}
}

func TestIsProduction(t *testing.T) {
	t.Setenv("APP_ENV", "")
	t.Setenv("GO_ENV", "")
	t.Setenv("ENVIRONMENT", "")
	t.Setenv("RAILWAY_ENVIRONMENT_ID", "")
	if IsProduction() {
		t.Fatal("empty env must not be production")
	}
	t.Setenv("APP_ENV", "production")
	if !IsProduction() {
		t.Fatal("APP_ENV=production")
	}
	t.Setenv("APP_ENV", "prod")
	if !IsProduction() {
		t.Fatal("APP_ENV=prod")
	}
}

func TestIsDevelopment(t *testing.T) {
	t.Setenv("APP_ENV", "")
	t.Setenv("GO_ENV", "")
	t.Setenv("ENVIRONMENT", "")
	if IsDevelopment() {
		t.Fatal("unset must not count as development")
	}
	t.Setenv("APP_ENV", "development")
	if !IsDevelopment() {
		t.Fatal("APP_ENV=development")
	}
	t.Setenv("APP_ENV", "local")
	if !IsDevelopment() {
		t.Fatal("APP_ENV=local")
	}
}
