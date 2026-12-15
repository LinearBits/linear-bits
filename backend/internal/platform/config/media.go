package config

import (
	"crypto/hmac"
	"fmt"
	"strconv"
	"strings"
	"time"
)

const maxPreviousSigningWindowSeconds = int64(time.Hour / time.Second)

// Media configures the media store mounted at /media (internal/platform/media,
// which reads it through its own config package).
type Media struct {
	Port                string
	StorageProvider     string
	FileUploadDir       string
	FileUploadMaxMB     int64
	ServiceToken        string
	SigningSecret       string
	SigningSecretPrev   string
	SigningPrevNotAfter string
	S3Region            string
	S3Bucket            string
	S3Prefix            string
	S3Endpoint          string
	S3BaseURL           string
	S3AccessKeyID       string
	S3SecretAccessKey   string
	S3ForcePathStyle    string
	S3ServerSideEncrypt string
}

// LoadMedia reads the Media section from the process environment.
func LoadMedia() Media { return loadMedia(processEnv) }

func loadMedia(get Lookup) Media {
	cfg := Media{
		Port:                getOrDefault(get, "PORT", "8083"),
		StorageProvider:     getOrDefault(get, "STORAGE_PROVIDER", "auto"),
		FileUploadDir:       getOrDefault(get, "FILE_UPLOAD_DIR", "./uploads"),
		FileUploadMaxMB:     getInt64OrDefault(get, "FILE_UPLOAD_MAX_MB", 50),
		ServiceToken:        get("LINEAR_ASSET_SERVICE_TOKEN"),
		SigningSecret:       get("SIGNING_SECRET"),
		SigningSecretPrev:   get("SIGNING_SECRET_PREVIOUS"),
		SigningPrevNotAfter: get("SIGNING_SECRET_PREVIOUS_NOT_AFTER"),
		S3Region:            getOrDefault(get, "S3_REGION", "us-east-1"),
		S3Bucket:            get("S3_BUCKET"),
		S3Prefix:            get("S3_PREFIX"),
		S3Endpoint:          get("S3_ENDPOINT"),
		S3BaseURL:           get("S3_BASE_URL"),
		S3AccessKeyID:       get("S3_ACCESS_KEY_ID"),
		S3SecretAccessKey:   get("S3_SECRET_ACCESS_KEY"),
		S3ForcePathStyle:    get("S3_FORCE_PATH_STYLE"),
		S3ServerSideEncrypt: get("S3_SSE"),
	}
	cfg.StorageProvider = ResolveMediaStorageProvider(cfg)
	return cfg
}

// S3Configured reports whether enough S3 settings are present to open a bucket.
func (c Media) S3Configured() bool {
	if strings.TrimSpace(c.S3Bucket) == "" {
		return false
	}
	ak := strings.TrimSpace(c.S3AccessKeyID)
	sk := strings.TrimSpace(c.S3SecretAccessKey)
	// Credentials must be provided together (or both omitted for default chain).
	return (ak == "") == (sk == "")
}

// ResolveMediaStorageProvider picks s3 when configured, otherwise local (Railway volume / disk).
// Explicit STORAGE_PROVIDER=s3|local wins; auto/empty follows S3Configured().
func ResolveMediaStorageProvider(c Media) string {
	switch strings.ToLower(strings.TrimSpace(c.StorageProvider)) {
	case "s3":
		return "s3"
	case "local":
		return "local"
	default: // auto / empty / unknown → prefer S3 when ready
		if c.S3Configured() {
			return "s3"
		}
		return "local"
	}
}

func (c Media) MaxBytes() int64 {
	if c.FileUploadMaxMB <= 0 {
		return 50 * 1024 * 1024
	}
	return c.FileUploadMaxMB * 1024 * 1024
}

// SecretsConfigured reports whether auth/signing secrets are present.
func (c Media) SecretsConfigured() bool {
	return c.SecretsConfiguredAt(time.Now().Unix())
}

// SecretsConfiguredAt reports whether auth/signing configuration is usable at now.
func (c Media) SecretsConfiguredAt(now int64) bool {
	if strings.TrimSpace(c.ServiceToken) == "" || strings.TrimSpace(c.SigningSecret) == "" {
		return false
	}
	_, err := c.PreviousSigningSecretNotAfter(now)
	return err == nil
}

// PreviousSigningSecretNotAfter parses and bounds the absolute secondary-key cutoff.
func (c Media) PreviousSigningSecretNotAfter(now int64) (int64, error) {
	previous := strings.TrimSpace(c.SigningSecretPrev)
	rawCutoff := strings.TrimSpace(c.SigningPrevNotAfter)
	if previous == "" && rawCutoff == "" {
		return 0, nil
	}
	if previous == "" || rawCutoff == "" {
		return 0, fmt.Errorf("SIGNING_SECRET_PREVIOUS and SIGNING_SECRET_PREVIOUS_NOT_AFTER must be configured together")
	}
	if hmac.Equal([]byte(c.SigningSecret), []byte(c.SigningSecretPrev)) {
		return 0, fmt.Errorf("SIGNING_SECRET_PREVIOUS must differ from SIGNING_SECRET")
	}
	cutoff, err := strconv.ParseInt(rawCutoff, 10, 64)
	if err != nil || cutoff <= 0 {
		return 0, fmt.Errorf("SIGNING_SECRET_PREVIOUS_NOT_AFTER must be a positive Unix timestamp")
	}
	if cutoff > now && cutoff-now > maxPreviousSigningWindowSeconds {
		return 0, fmt.Errorf("SIGNING_SECRET_PREVIOUS_NOT_AFTER must be no more than one hour in the future")
	}
	return cutoff, nil
}

func (c Media) StorageConfig() map[string]string {
	baseURL := "/uploads"
	if c.StorageProvider == "s3" {
		baseURL = c.S3BaseURL
	}
	return map[string]string{
		"base_dir":          c.FileUploadDir,
		"base_url":          baseURL,
		"signing_secret":    c.SigningSecret,
		"region":            c.S3Region,
		"bucket":            c.S3Bucket,
		"prefix":            c.S3Prefix,
		"endpoint":          c.S3Endpoint,
		"access_key_id":     c.S3AccessKeyID,
		"secret_access_key": c.S3SecretAccessKey,
		"force_path_style":  c.S3ForcePathStyle,
		"sse":               c.S3ServerSideEncrypt,
	}
}

func getOrDefault(get Lookup, key, fallback string) string {
	if v := get(key); v != "" {
		return v
	}
	return fallback
}

func getInt64OrDefault(get Lookup, key string, fallback int64) int64 {
	raw := get(key)
	if raw == "" {
		return fallback
	}
	n, err := strconv.ParseInt(raw, 10, 64)
	if err != nil {
		return fallback
	}
	return n
}
