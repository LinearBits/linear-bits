package app

import (
	"log/slog"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/media/storage"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
)

func openJobsPrivateWorkspace(cfg config.JobsPrivateWorkspace) jobcontract.PrivateWorkspace {
	if cfg.Bucket == "" {
		return jobcontract.PrivateWorkspace{}
	}
	store, err := storage.NewS3Storage(map[string]string{
		"bucket": cfg.Bucket, "endpoint": cfg.Endpoint, "region": cfg.Region,
		"access_key_id": cfg.AccessKey, "secret_access_key": cfg.SecretKey,
		"force_path_style": "false",
	})
	if err != nil {
		slog.Warn("Jobs private workspace disabled: cannot initialize dedicated storage", "error", err)
		return jobcontract.PrivateWorkspace{}
	}
	return jobcontract.PrivateWorkspace{Store: store, Email: cfg.Email, Key: cfg.Key}
}
