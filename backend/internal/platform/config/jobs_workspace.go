package config

import (
	"net/url"
	"strings"
)

// JobsPrivateWorkspace must have its own bucket and credentials. An incomplete
// configuration disables the workspace without affecting public Jobs features.
type JobsPrivateWorkspace struct {
	Email, Key                                     string
	Bucket, Endpoint, Region, AccessKey, SecretKey string
}

func loadJobsPrivateWorkspace(get Lookup) JobsPrivateWorkspace {
	value := func(name string) string { return strings.TrimSpace(get("JOBS_PRIVATE_" + name)) }
	cfg := JobsPrivateWorkspace{
		Email: value("EMAIL"), Key: value("KEY"),
		Bucket: value("S3_BUCKET"), Endpoint: value("S3_ENDPOINT"), Region: value("S3_REGION"),
		AccessKey: value("S3_ACCESS_KEY_ID"), SecretKey: value("S3_SECRET_ACCESS_KEY"),
	}
	endpoint, err := url.Parse(cfg.Endpoint)
	if err != nil || endpoint.Scheme != "https" || endpoint.Host == "" || endpoint.User != nil ||
		endpoint.RawQuery != "" || endpoint.Fragment != "" || (endpoint.Path != "" && endpoint.Path != "/") ||
		cfg.Bucket == "" || strings.EqualFold(cfg.Bucket, strings.TrimSpace(get("S3_BUCKET"))) ||
		cfg.AccessKey == "" || cfg.SecretKey == "" || cfg.Email == "" || cfg.Key == "" {
		return JobsPrivateWorkspace{}
	}
	if cfg.Region == "" {
		cfg.Region = "auto"
	}
	return cfg
}
