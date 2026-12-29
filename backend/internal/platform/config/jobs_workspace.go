package config

import (
	"net"
	"net/url"
	"path/filepath"
	"strings"
)

// JobsPrivateWorkspace uses a dedicated bucket or an explicit local development archive.
type JobsPrivateWorkspace struct {
	Email, Key, LocalDir                           string
	Bucket, Endpoint, Region, AccessKey, SecretKey string
}

func loadJobsPrivateWorkspace(get Lookup) JobsPrivateWorkspace {
	value := func(name string) string { return strings.TrimSpace(get("JOBS_PRIVATE_" + name)) }
	cfg := JobsPrivateWorkspace{
		Email: value("EMAIL"), Key: value("KEY"),
		Bucket: value("S3_BUCKET"), Endpoint: value("S3_ENDPOINT"), Region: value("S3_REGION"),
		AccessKey: value("S3_ACCESS_KEY_ID"), SecretKey: value("S3_SECRET_ACCESS_KEY"),
	}
	if dir := value("LOCAL_DIR"); dir != "" {
		env := loadEnvironment(get)
		app, err := url.Parse(strings.TrimSpace(get("APP_URL")))
		if err != nil || !env.Development || env.Production || !filepath.IsAbs(dir) ||
			cfg.Email == "" || cfg.Key == "" || cfg.Bucket != "" || cfg.Endpoint != "" ||
			(app.Scheme != "http" && app.Scheme != "https") ||
			(app.Hostname() != "localhost" && !net.ParseIP(app.Hostname()).IsLoopback()) {
			return JobsPrivateWorkspace{}
		}
		cfg.LocalDir = filepath.Clean(dir)
		return cfg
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
