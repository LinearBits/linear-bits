package profile

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"
	"unicode"
)

const (
	maxStorageUploadBytes         = 20 << 20
	maxGoogleDriveMultipartBytes  = 5_000_000
	maxStorageUploadResponseBytes = 64 << 10
	storageOperationLeaseTTL      = 90 * time.Second
)

var (
	ErrStorageNotConfigured         = errStorageIntegrationNotConfigured
	ErrStorageAuthorizationRequired = errors.New("storage authorization must be reconnected")
	ErrStorageProviderUnavailable   = errors.New("storage provider is unavailable")
	ErrStorageUploadInvalid         = errors.New("invalid storage upload")
	ErrStorageUploadFailed          = errors.New("storage upload failed")
	ErrStorageUploadConflict        = errors.New("storage connection changed; retry the upload")
)

// StorageUploadResult is the credential-free receipt returned after an export
// has been persisted by the active profile storage integration.
type StorageUploadResult struct {
	Provider    string    `json:"provider"`
	Filename    string    `json:"filename"`
	ContentType string    `json:"contentType"`
	Size        int64     `json:"size"`
	RemoteID    string    `json:"remoteId,omitempty"`
	Path        string    `json:"path,omitempty"`
	URL         string    `json:"url,omitempty"`
	UploadedAt  time.Time `json:"uploadedAt"`
}

type storageUploadStore interface {
	GetActiveStorageIntegration(ctx context.Context, profileID string) (storedStorageIntegration, bool, error)
	RefreshStorageOAuthCredential(ctx context.Context, profileID, provider string, force bool) (storedStorageIntegration, oauthCredentialPayload, error)
}

type storageRemoteObject struct {
	RemoteID string
	Path     string
	URL      string
}

type storageUploadService struct {
	store       storageUploadStore
	now         func() time.Time
	decrypt     func([]byte, string, any) error
	uniqueName  func(string) (string, error)
	uploadOAuth func(context.Context, string, string, string, string, []byte) (storageRemoteObject, error)
	uploadS3    func(context.Context, s3StorageConfig, s3CredentialPayload, string, string, []byte) (storageRemoteObject, error)
}

func newStorageUploadService(store storageUploadStore) *storageUploadService {
	return &storageUploadService{
		store:       store,
		now:         func() time.Time { return time.Now().UTC() },
		decrypt:     decryptJSONSecret,
		uniqueName:  collisionSafeStorageFilename,
		uploadOAuth: uploadOAuthStorageObject,
		uploadS3:    uploadS3StorageObject,
	}
}

// UploadToActiveStorage securely uploads document bytes through the active
// storage integration owned by profileID. Credentials are decrypted only for
// this call and are never included in the result.
func (r *Repository) UploadToActiveStorage(ctx context.Context, profileID, filename, contentType string, data []byte) (StorageUploadResult, error) {
	return newStorageUploadService(r).upload(ctx, profileID, filename, contentType, data)
}

func (s *storageUploadService) upload(ctx context.Context, profileID, filename, contentType string, data []byte) (StorageUploadResult, error) {
	filename, contentType, err := normalizeStorageUpload(filename, contentType, data)
	if err != nil {
		return StorageUploadResult{}, err
	}
	filename, err = s.uniqueName(filename)
	if err != nil {
		return StorageUploadResult{}, err
	}
	for attempt := 0; attempt < 2; attempt++ {
		integration, configured, err := s.store.GetActiveStorageIntegration(ctx, profileID)
		if err != nil {
			return StorageUploadResult{}, err
		}
		if !configured {
			return StorageUploadResult{}, ErrStorageNotConfigured
		}
		if integration.Provider == "google_drive" && len(data) > maxGoogleDriveMultipartBytes {
			return StorageUploadResult{}, ErrStorageUploadInvalid
		}
		var remote storageRemoteObject
		switch integration.Provider {
		case "s3":
			if integration.AuthKind != "s3" {
				return StorageUploadResult{}, errors.New("stored storage configuration invalid")
			}
			var config s3StorageConfig
			var credential s3CredentialPayload
			if json.Unmarshal(integration.Config, &config) != nil {
				return StorageUploadResult{}, errors.New("stored storage configuration invalid")
			}
			config, err = normalizeS3StorageConfig(config)
			if err != nil || s.decrypt(integration.CredentialsEnc, storageCredentialScope(profileID, integration.Provider), &credential) != nil || validateS3Credential(credential) != nil {
				return StorageUploadResult{}, errors.New("stored storage configuration invalid")
			}
			remote, err = s.uploadS3(ctx, config, credential, filename, contentType, data)
		case "google_drive", "onedrive", "dropbox":
			if integration.AuthKind != "oauth" {
				return StorageUploadResult{}, errors.New("stored storage configuration invalid")
			}
			var credential oauthCredentialPayload
			if s.decrypt(integration.CredentialsEnc, storageCredentialScope(profileID, integration.Provider), &credential) != nil {
				return StorageUploadResult{}, errors.New("stored storage credential invalid")
			}
			expiresAt := credential.ExpiresAt
			if expiresAt.IsZero() && integration.TokenExpiresAt != nil {
				expiresAt = *integration.TokenExpiresAt
			}
			if !expiresAt.IsZero() && expiresAt.Before(s.now().Add(time.Minute)) {
				refreshedIntegration, refreshed, refreshErr := s.store.RefreshStorageOAuthCredential(ctx, profileID, integration.Provider, false)
				if refreshErr != nil {
					if errors.Is(refreshErr, errStorageCredentialChanged) {
						continue
					}
					if errors.Is(refreshErr, ErrStorageProviderUnavailable) {
						return StorageUploadResult{}, ErrStorageProviderUnavailable
					}
					if errors.Is(refreshErr, ErrStorageAuthorizationRequired) {
						return StorageUploadResult{}, ErrStorageAuthorizationRequired
					}
					return StorageUploadResult{}, refreshErr
				}
				if !refreshedIntegration.Active {
					return StorageUploadResult{}, ErrStorageUploadConflict
				}
				integration = refreshedIntegration
				credential = refreshed
			}
			if strings.TrimSpace(credential.AccessToken) == "" {
				return StorageUploadResult{}, ErrStorageAuthorizationRequired
			}
			remote, err = s.uploadOAuth(ctx, integration.Provider, credential.AccessToken, filename, contentType, data)
			if storageUploadHTTPStatus(err) == http.StatusUnauthorized {
				refreshedIntegration, refreshed, refreshErr := s.store.RefreshStorageOAuthCredential(ctx, profileID, integration.Provider, true)
				if refreshErr != nil {
					switch {
					case errors.Is(refreshErr, context.Canceled), errors.Is(refreshErr, context.DeadlineExceeded):
						return StorageUploadResult{}, refreshErr
					case errors.Is(refreshErr, ErrStorageAuthorizationRequired):
						return StorageUploadResult{}, ErrStorageAuthorizationRequired
					case errors.Is(refreshErr, ErrStorageProviderUnavailable):
						return StorageUploadResult{}, ErrStorageProviderUnavailable
					default:
						return StorageUploadResult{}, refreshErr
					}
				}
				if !refreshedIntegration.Active {
					return StorageUploadResult{}, ErrStorageUploadConflict
				}
				integration = refreshedIntegration
				credential = refreshed
				remote, err = s.uploadOAuth(ctx, integration.Provider, credential.AccessToken, filename, contentType, data)
				if storageUploadHTTPStatus(err) == http.StatusUnauthorized {
					return StorageUploadResult{}, ErrStorageAuthorizationRequired
				}
			}
		default:
			return StorageUploadResult{}, errors.New("stored storage provider invalid")
		}
		if err != nil {
			return StorageUploadResult{}, err
		}
		return StorageUploadResult{
			Provider:    integration.Provider,
			Filename:    filename,
			ContentType: contentType,
			Size:        int64(len(data)),
			RemoteID:    remote.RemoteID,
			Path:        remote.Path,
			URL:         remote.URL,
			UploadedAt:  s.now(),
		}, nil
	}
	return StorageUploadResult{}, ErrStorageUploadConflict
}

func normalizeStorageUpload(filename, contentType string, data []byte) (string, string, error) {
	contentType = strings.ToLower(strings.TrimSpace(strings.Split(contentType, ";")[0]))
	var extension string
	switch contentType {
	case "application/pdf":
		extension = ".pdf"
	case "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
		extension = ".docx"
	default:
		return "", "", ErrStorageUploadInvalid
	}
	if len(data) == 0 || len(data) > maxStorageUploadBytes {
		return "", "", ErrStorageUploadInvalid
	}
	filename = strings.TrimSpace(filename)
	if filename == "" || strings.ContainsAny(filename, `/\\`) || strings.IndexFunc(filename, unicode.IsControl) >= 0 {
		return "", "", ErrStorageUploadInvalid
	}
	if !strings.HasSuffix(strings.ToLower(filename), extension) {
		return "", "", ErrStorageUploadInvalid
	}
	base := strings.TrimSpace(filename[:len(filename)-len(extension)])
	var safe strings.Builder
	separator := false
	for _, value := range base {
		switch {
		case value >= 'a' && value <= 'z', value >= 'A' && value <= 'Z', value >= '0' && value <= '9':
			safe.WriteRune(value)
			separator = false
		case value == '-', value == '_', value == ' ', value == '.':
			if !separator && safe.Len() > 0 {
				safe.WriteByte('_')
				separator = true
			}
		}
	}
	name := strings.Trim(safe.String(), "_")
	if name == "" {
		name = "resume"
	}
	if len(name) > 100 {
		name = strings.TrimRight(name[:100], "_")
	}
	return name + extension, contentType, nil
}

type oauthStorageUploadEndpoints struct {
	googleUpload    string
	oneDriveAppRoot string
	dropboxUpload   string
}

type storageUploadHTTPError struct {
	status int
}

func (e *storageUploadHTTPError) Error() string { return "storage provider rejected upload" }
func (e *storageUploadHTTPError) Unwrap() error { return ErrStorageUploadFailed }

func storageUploadHTTPStatus(err error) int {
	var statusErr *storageUploadHTTPError
	if errors.As(err, &statusErr) {
		return statusErr.status
	}
	return 0
}

var defaultOAuthStorageUploadEndpoints = oauthStorageUploadEndpoints{
	googleUpload:    "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink",
	oneDriveAppRoot: "https://graph.microsoft.com/v1.0/me/drive/special/approot:",
	dropboxUpload:   "https://content.dropboxapi.com/2/files/upload",
}

func uploadOAuthStorageObject(ctx context.Context, provider, token, filename, contentType string, data []byte) (storageRemoteObject, error) {
	client := &http.Client{
		Timeout: storageHTTPTimeout,
		CheckRedirect: func(_ *http.Request, _ []*http.Request) error {
			return http.ErrUseLastResponse
		},
	}
	return uploadOAuthStorageObjectWithClient(ctx, client, defaultOAuthStorageUploadEndpoints, provider, token, filename, contentType, data)
}

func uploadOAuthStorageObjectWithClient(ctx context.Context, client *http.Client, endpoints oauthStorageUploadEndpoints, provider, token, filename, contentType string, data []byte) (storageRemoteObject, error) {
	switch provider {
	case "google_drive":
		boundary, err := randomURLToken(12)
		if err != nil {
			return storageRemoteObject{}, err
		}
		metadata, _ := json.Marshal(map[string]string{"name": filename})
		var payload bytes.Buffer
		fmt.Fprintf(&payload, "--%s\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n", boundary)
		payload.Write(metadata)
		fmt.Fprintf(&payload, "\r\n--%s\r\nContent-Type: %s\r\n\r\n", boundary, contentType)
		payload.Write(data)
		fmt.Fprintf(&payload, "\r\n--%s--\r\n", boundary)
		response, err := doStorageUploadRequest(ctx, client, http.MethodPost, endpoints.googleUpload, token, "multipart/related; boundary="+boundary, payload.Bytes(), nil)
		if err != nil {
			return storageRemoteObject{}, err
		}
		var uploaded struct {
			ID          string `json:"id"`
			WebViewLink string `json:"webViewLink"`
		}
		if err := decodeStorageUploadResponse(response, &uploaded); err != nil || strings.TrimSpace(uploaded.ID) == "" {
			if err != nil {
				return storageRemoteObject{}, err
			}
			return storageRemoteObject{}, ErrStorageUploadFailed
		}
		return storageRemoteObject{RemoteID: uploaded.ID, Path: filename, URL: safeStorageResultURL(uploaded.WebViewLink)}, nil
	case "onedrive":
		target := strings.TrimRight(endpoints.oneDriveAppRoot, "/") + "/" + url.PathEscape(filename) + ":/content"
		response, err := doStorageUploadRequest(ctx, client, http.MethodPut, target, token, contentType, data, nil)
		if err != nil {
			return storageRemoteObject{}, err
		}
		var uploaded struct {
			ID     string `json:"id"`
			WebURL string `json:"webUrl"`
		}
		if err := decodeStorageUploadResponse(response, &uploaded); err != nil || strings.TrimSpace(uploaded.ID) == "" {
			if err != nil {
				return storageRemoteObject{}, err
			}
			return storageRemoteObject{}, ErrStorageUploadFailed
		}
		return storageRemoteObject{RemoteID: uploaded.ID, Path: filename, URL: safeStorageResultURL(uploaded.WebURL)}, nil
	case "dropbox":
		path := "/" + filename
		argument, _ := json.Marshal(map[string]any{"path": path, "mode": "add", "autorename": false, "mute": true, "strict_conflict": true})
		response, err := doStorageUploadRequest(ctx, client, http.MethodPost, endpoints.dropboxUpload, token, "application/octet-stream", data, map[string]string{"Dropbox-API-Arg": string(argument)})
		if err != nil {
			return storageRemoteObject{}, err
		}
		var uploaded struct {
			ID string `json:"id"`
		}
		if err := decodeStorageUploadResponse(response, &uploaded); err != nil || strings.TrimSpace(uploaded.ID) == "" {
			if err != nil {
				return storageRemoteObject{}, err
			}
			return storageRemoteObject{}, ErrStorageUploadFailed
		}
		return storageRemoteObject{RemoteID: uploaded.ID, Path: path}, nil
	default:
		return storageRemoteObject{}, ErrStorageProviderUnavailable
	}
}

func doStorageUploadRequest(ctx context.Context, client *http.Client, method, target, token, contentType string, body []byte, headers map[string]string) (*http.Response, error) {
	request, err := http.NewRequestWithContext(ctx, method, target, bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	request.Header.Set("Authorization", "Bearer "+token)
	request.Header.Set("Content-Type", contentType)
	for name, value := range headers {
		request.Header.Set(name, value)
	}
	response, err := client.Do(request)
	if err != nil {
		return nil, storageUploadTransportError(ctx, err)
	}
	return response, nil
}

func decodeStorageUploadResponse(response *http.Response, target any) error {
	if response == nil {
		return ErrStorageUploadFailed
	}
	defer response.Body.Close()
	body, err := io.ReadAll(io.LimitReader(response.Body, maxStorageUploadResponseBytes+1))
	if err != nil || len(body) > maxStorageUploadResponseBytes {
		return ErrStorageUploadFailed
	}
	if response.StatusCode < 200 || response.StatusCode >= 300 {
		return &storageUploadHTTPError{status: response.StatusCode}
	}
	if json.Unmarshal(body, target) != nil {
		return ErrStorageUploadFailed
	}
	return nil
}

func uploadS3StorageObject(ctx context.Context, config s3StorageConfig, credential s3CredentialPayload, filename, contentType string, data []byte) (storageRemoteObject, error) {
	client, err := safeS3HTTPClient(config.Endpoint)
	if err != nil {
		return storageRemoteObject{}, ErrStorageUploadFailed
	}
	return uploadS3StorageObjectWithClient(ctx, client, config, credential, filename, contentType, data)
}

func uploadS3StorageObjectWithClient(ctx context.Context, client *http.Client, config s3StorageConfig, credential s3CredentialPayload, filename, contentType string, data []byte) (storageRemoteObject, error) {
	key := filename
	if config.Prefix != "" {
		key = config.Prefix + "/" + filename
	}
	target := config.Endpoint + "/" + config.Bucket + "/" + escapeStorageObjectKey(key)
	request, err := http.NewRequestWithContext(ctx, http.MethodPut, target, bytes.NewReader(data))
	if err != nil {
		return storageRemoteObject{}, err
	}
	request.Header.Set("Content-Type", contentType)
	request.Header.Set("If-None-Match", "*")
	signS3Request(request, data, credential, config.Region, time.Now())
	response, err := client.Do(request)
	if err != nil {
		return storageRemoteObject{}, storageUploadTransportError(ctx, err)
	}
	defer response.Body.Close()
	_, readErr := io.Copy(io.Discard, io.LimitReader(response.Body, maxStorageUploadResponseBytes+1))
	if readErr != nil || response.StatusCode < 200 || response.StatusCode >= 300 {
		return storageRemoteObject{}, ErrStorageUploadFailed
	}
	return storageRemoteObject{RemoteID: strings.Trim(response.Header.Get("ETag"), `"`), Path: config.Bucket + "/" + key}, nil
}

func storageUploadTransportError(ctx context.Context, err error) error {
	if ctx.Err() != nil {
		return ctx.Err()
	}
	if errors.Is(err, context.DeadlineExceeded) {
		return context.DeadlineExceeded
	}
	var timeout interface{ Timeout() bool }
	if errors.As(err, &timeout) && timeout.Timeout() {
		return context.DeadlineExceeded
	}
	return ErrStorageUploadFailed
}

func escapeStorageObjectKey(key string) string {
	parts := strings.Split(key, "/")
	for index := range parts {
		parts[index] = url.PathEscape(parts[index])
	}
	return strings.Join(parts, "/")
}

func safeStorageResultURL(raw string) string {
	parsed, err := url.Parse(strings.TrimSpace(raw))
	if err != nil || parsed.Scheme != "https" || parsed.Hostname() == "" || parsed.User != nil {
		return ""
	}
	return parsed.String()
}

func collisionSafeStorageFilename(filename string) (string, error) {
	separator := strings.LastIndexByte(filename, '.')
	if separator <= 0 || separator == len(filename)-1 {
		return "", ErrStorageUploadInvalid
	}
	token, err := randomURLToken(6)
	if err != nil {
		return "", err
	}
	return filename[:separator] + "_" + token + filename[separator:], nil
}
