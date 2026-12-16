package config

import "testing"

func TestJobsPrivateWorkspaceRequiresIndependentBucket(t *testing.T) {
	env := map[string]string{
		"S3_BUCKET": "media", "JOBS_PRIVATE_EMAIL": "owner@example.invalid",
		"JOBS_PRIVATE_KEY": "test", "JOBS_PRIVATE_S3_BUCKET": "personal",
		"JOBS_PRIVATE_S3_ACCESS_KEY_ID": "access", "JOBS_PRIVATE_S3_SECRET_ACCESS_KEY": "secret",
		"JOBS_PRIVATE_S3_ENDPOINT": "https://objects.example.invalid",
	}
	read := func(key string) string { return env[key] }
	if got := loadJobsPrivateWorkspace(read); got.Bucket != "personal" || got.Region != "auto" {
		t.Fatal("independent workspace missing")
	}
	for k, v := range env {
		if k == "S3_BUCKET" {
			continue
		}
		env[k] = ""
		if loadJobsPrivateWorkspace(read) != (JobsPrivateWorkspace{}) {
			t.Errorf("enabled without %s", k)
		}
		env[k] = v
	}
	env["JOBS_PRIVATE_S3_BUCKET"] = "media"
	if loadJobsPrivateWorkspace(read).Bucket != "" {
		t.Fatal("accepted shared bucket")
	}
	env["JOBS_PRIVATE_S3_BUCKET"] = "personal"
	env["JOBS_PRIVATE_S3_ENDPOINT"] = "http://objects.example.invalid"
	if loadJobsPrivateWorkspace(read).Bucket != "" {
		t.Fatal("accepted insecure endpoint")
	}
}
