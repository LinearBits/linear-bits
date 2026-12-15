package config

import "testing"

func TestResolveStorageProvider(t *testing.T) {
	cases := []struct {
		name string
		cfg  Config
		want string
	}{
		{
			name: "explicit local",
			cfg:  Config{StorageProvider: "local", S3Bucket: "b"},
			want: "local",
		},
		{
			name: "explicit s3",
			cfg:  Config{StorageProvider: "s3", S3Bucket: "b"},
			want: "s3",
		},
		{
			name: "auto uses s3 when configured",
			cfg:  Config{StorageProvider: "auto", S3Bucket: "b", S3AccessKeyID: "a", S3SecretAccessKey: "s"},
			want: "s3",
		},
		{
			name: "auto falls back to local without bucket",
			cfg:  Config{StorageProvider: "auto"},
			want: "local",
		},
		{
			name: "auto falls back when credentials incomplete",
			cfg:  Config{StorageProvider: "", S3Bucket: "b", S3AccessKeyID: "only-key"},
			want: "local",
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := ResolveStorageProvider(tc.cfg); got != tc.want {
				t.Fatalf("got %q want %q", got, tc.want)
			}
		})
	}
}

func TestSecretsConfigured(t *testing.T) {
	const now = int64(1_700_000_000)
	if (Config{}).SecretsConfiguredAt(now) {
		t.Fatal("empty config should not be configured")
	}
	base := Config{ServiceToken: "token", SigningSecret: "active-key"}
	tests := []struct {
		name string
		cfg  Config
		want bool
	}{
		{name: "no rollover", cfg: base, want: true},
		{name: "previous missing cutoff", cfg: Config{ServiceToken: "token", SigningSecret: "active-key", SigningSecretPrev: "secondary-key"}},
		{name: "invalid cutoff", cfg: Config{ServiceToken: "token", SigningSecret: "active-key", SigningSecretPrev: "secondary-key", SigningPrevNotAfter: "invalid"}},
		{name: "nonpositive cutoff", cfg: Config{ServiceToken: "token", SigningSecret: "active-key", SigningSecretPrev: "secondary-key", SigningPrevNotAfter: "0"}},
		{name: "cutoff beyond one hour", cfg: Config{ServiceToken: "token", SigningSecret: "active-key", SigningSecretPrev: "secondary-key", SigningPrevNotAfter: "1700003601"}},
		{name: "identical keys", cfg: Config{ServiceToken: "token", SigningSecret: "same-key", SigningSecretPrev: "same-key", SigningPrevNotAfter: "1700000060"}},
		{name: "cutoff without previous", cfg: Config{ServiceToken: "token", SigningSecret: "active-key", SigningPrevNotAfter: "1700000060"}},
		{name: "before cutoff", cfg: Config{ServiceToken: "token", SigningSecret: "active-key", SigningSecretPrev: "secondary-key", SigningPrevNotAfter: "1700000060"}, want: true},
		{name: "at cutoff", cfg: Config{ServiceToken: "token", SigningSecret: "active-key", SigningSecretPrev: "secondary-key", SigningPrevNotAfter: "1700000000"}, want: true},
		{name: "after cutoff remains ready", cfg: Config{ServiceToken: "token", SigningSecret: "active-key", SigningSecretPrev: "secondary-key", SigningPrevNotAfter: "1699999999"}, want: true},
		{name: "rollover removed", cfg: base, want: true},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			if got := tc.cfg.SecretsConfiguredAt(now); got != tc.want {
				t.Fatalf("configured = %t, want %t", got, tc.want)
			}
		})
	}
}

func TestLoadPreviousSigningSecret(t *testing.T) {
	t.Setenv("SIGNING_SECRET_PREVIOUS", "test-previous-signing-key")
	t.Setenv("SIGNING_SECRET_PREVIOUS_NOT_AFTER", "1700000060")
	cfg := Load()
	if got := cfg.SigningSecretPrev; got != "test-previous-signing-key" {
		t.Fatal("previous signing secret was not loaded")
	}
	cutoff, err := cfg.PreviousSigningSecretNotAfter(1_700_000_000)
	if err != nil {
		t.Fatal(err)
	}
	if cutoff != 1_700_000_060 {
		t.Fatalf("cutoff = %d", cutoff)
	}
}
