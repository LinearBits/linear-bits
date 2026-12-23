package http

import (
	"log/slog"
	"net/http"

	"github.com/LinearBits/linear-bits/internal/platform/media/auth"
	"github.com/LinearBits/linear-bits/internal/platform/media/config"
	"github.com/LinearBits/linear-bits/internal/platform/media/storage"
)

// NewServer builds the media HTTP router. Public and signed GETs stay
// unauthenticated. Uploads require X-Linear-Asset-Token, and tenant file
// routes also require X-Linear-Asset-Tenant. The learner session is not a
// substitute for either.
func NewServer(cfg config.Config, store storage.Storage) http.Handler {
	mux := http.NewServeMux()
	Register(mux, cfg, store)
	return mux
}

// Register attaches media routes to an existing mux. Patterns are the ERP
// contract: /v1/objects/*, /v1/public, /uploads/public, /v1/signed, /v1/files,
// and /v1/plugins.
func Register(mux *http.ServeMux, cfg config.Config, store storage.Storage) {
	h := NewHandler(cfg, store)
	token := auth.Middleware(cfg.ServiceToken)
	tenant := func(next http.Handler) http.Handler {
		return token(auth.TenantScope(next))
	}

	mux.HandleFunc("GET /health", h.Health)
	mux.HandleFunc("GET /uploads/public/{name}", h.ServePublicObject)
	mux.HandleFunc("GET /v1/public/{name}", h.ServePublicObject)
	mux.HandleFunc("GET /v1/signed", h.ServeSignedPrivate)

	mux.Handle("POST /v1/objects/public", token(http.HandlerFunc(h.UploadPublicObject)))
	mux.Handle("POST /v1/objects/private", token(http.HandlerFunc(h.UploadPrivateObject)))

	mux.Handle("POST /v1/files/", tenant(http.HandlerFunc(h.UploadFile)))
	mux.Handle("GET /v1/files/{key...}", tenant(http.HandlerFunc(h.DownloadFile)))
	mux.Handle("DELETE /v1/files/{key...}", tenant(http.HandlerFunc(h.DeleteFile)))
	mux.Handle("PUT /v1/plugins/{tenantId}/{pluginId}/{filename}", tenant(http.HandlerFunc(h.PutPluginAsset)))
	mux.Handle("GET /v1/plugins/{tenantId}/{pluginId}/{filename}", tenant(http.HandlerFunc(h.GetPluginAsset)))
	mux.Handle("DELETE /v1/plugins/{tenantId}/{pluginId}/{filename}", tenant(http.HandlerFunc(h.DeletePluginAsset)))
}

// NewStore loads media configuration and creates the storage backend. When
// media secrets or required S3 settings are missing/invalid, it logs and
// returns a zero config with a nil store so Learn continues serving.
func NewStore() (config.Config, storage.Storage) {
	cfg := config.Load()
	if !cfg.SecretsConfigured() {
		slog.Warn("media routes disabled", "reason", "LINEAR_ASSET_SERVICE_TOKEN or SIGNING_SECRET is unset or invalid")
		return config.Config{}, nil
	}
	if cfg.StorageProvider == "s3" && !cfg.S3Configured() {
		slog.Error("media routes disabled", "reason", "STORAGE_PROVIDER=s3 but S3 settings are incomplete")
		return config.Config{}, nil
	}
	store, err := storage.NewStorage(cfg.StorageProvider, cfg.StorageConfig())
	if err != nil {
		slog.Error("media routes disabled", "err", err)
		return config.Config{}, nil
	}
	return cfg, store
}

// MountStore registers media routes on mux for a previously created store.
func MountStore(mux *http.ServeMux, cfg config.Config, store storage.Storage) {
	if store == nil {
		return
	}
	Register(mux, cfg, store)
	slog.Info("media routes mounted", "provider", cfg.StorageProvider)
}

// Mount registers media routes when signing and the service token are configured.
// A Pad process without those secrets keeps serving Learn and leaves media
// unmounted.
func Mount(mux *http.ServeMux) storage.Storage {
	cfg, store := NewStore()
	MountStore(mux, cfg, store)
	return store
}
