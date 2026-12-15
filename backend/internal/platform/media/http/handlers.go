package http

import (
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"mime"
	"net/http"
	"path"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"

	platformconfig "github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/media/auth"
	"github.com/LinearBits/linear-bits/internal/platform/media/config"
	"github.com/LinearBits/linear-bits/internal/platform/media/signing"
	"github.com/LinearBits/linear-bits/internal/platform/media/storage"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

const (
	maxFileKeyLen        = 512
	multipartMemoryLimit = 8 << 20
)

var publicAllowedExt = map[string]bool{
	".jpg": true, ".jpeg": true, ".png": true, ".gif": true,
	".webp": true, ".pdf": true, ".csv": true, ".xlsx": true, ".xls": true,
	".txt": true, ".doc": true, ".docx": true,
}

var privateAllowedExt = map[string]bool{
	".jpg": true, ".jpeg": true, ".png": true, ".gif": true,
	".webp": true, ".pdf": true, ".csv": true, ".xlsx": true, ".xls": true,
	".txt": true, ".doc": true, ".docx": true, ".json": true, ".xml": true, ".zip": true,
}

// inlineSafeExt are the stored types a browser may render in place. Media is
// mounted on the API's own origin, and an inline .xml is served as text/xml,
// which runs an XHTML <script> there; everything outside this list downloads.
var inlineSafeExt = map[string]bool{
	".jpg": true, ".jpeg": true, ".png": true, ".gif": true, ".webp": true,
	".pdf": true, ".txt": true, ".csv": true, ".json": true,
	".mp4": true, ".webm": true, ".mp3": true, ".m4a": true,
	".ogg": true, ".wav": true,
}

var lessonMediaMimeByExt = map[string]string{
	".mp4": "video/mp4", ".webm": "video/webm", ".mp3": "audio/mpeg",
	".m4a": "audio/mp4", ".ogg": "audio/ogg", ".wav": "audio/wav",
}

var singleByteRange = regexp.MustCompile(`^bytes=([0-9]+-[0-9]*|-[0-9]+)$`)

// Handler serves blob upload and download APIs.
type Handler struct {
	cfg     config.Config
	storage storage.Storage
}

func NewHandler(cfg config.Config, store storage.Storage) *Handler {
	return &Handler{cfg: cfg, storage: store}
}

func (h *Handler) Health(w http.ResponseWriter, _ *http.Request) {
	if !h.cfg.SecretsConfigured() {
		httputil.WriteJSON(w, http.StatusServiceUnavailable, map[string]string{
			"status": "misconfigured",
			"error":  "media auth/signing configuration invalid",
		})
		return
	}
	sha := platformconfig.LoadRelease().BuildSHA
	httputil.WriteJSON(w, http.StatusOK, map[string]string{
		"status": "ok",
		"gitSha": sha,
	})
}

func (h *Handler) UploadPublicObject(w http.ResponseWriter, r *http.Request) {
	name, err := h.uploadObject(w, r, "public", publicAllowedExt)
	if err != nil {
		return
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]string{
		"name": name,
		"url":  "/uploads/public/" + name,
	})
}

func (h *Handler) UploadPrivateObject(w http.ResponseWriter, r *http.Request) {
	name, err := h.uploadObject(w, r, "private", privateAllowedExt)
	if err != nil {
		return
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]string{
		"name": name,
		"uri":  signing.PrivateURIPrefix + name,
	})
}

func (h *Handler) uploadObject(
	w http.ResponseWriter,
	r *http.Request,
	scope string,
	allowedExt map[string]bool,
) (string, error) {
	maxBytes := h.cfg.MaxBytes()
	if r.ContentLength > maxBytes {
		httputil.WriteErr(w, http.StatusRequestEntityTooLarge, "file too large")
		return "", fmt.Errorf("request body exceeds %d bytes", maxBytes)
	}
	r.Body = http.MaxBytesReader(w, r.Body, maxBytes)
	if err := r.ParseMultipartForm(multipartMemoryLimit); err != nil { // #nosec G120 -- MaxBytesReader above hard-limits the request body.
		var maxErr *http.MaxBytesError
		if errors.As(err, &maxErr) {
			httputil.WriteErr(w, http.StatusRequestEntityTooLarge, "file too large")
		} else {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid multipart form")
		}
		return "", err
	}
	if r.MultipartForm != nil {
		defer r.MultipartForm.RemoveAll()
	}

	file, handler, err := r.FormFile("file")
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "missing or invalid file field")
		return "", err
	}
	defer file.Close()

	ext := strings.ToLower(filepath.Ext(handler.Filename))
	if len(allowedExt) > 0 && (ext == "" || !allowedExt[ext]) {
		httputil.WriteErr(w, http.StatusBadRequest, "file type not allowed")
		return "", fmt.Errorf("file type not allowed")
	}

	filename := uuid.New().String() + ext
	safeName := SafeFilenameForPath(filename)
	if safeName == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid filename")
		return "", fmt.Errorf("invalid filename")
	}

	storageKey := scope + "/" + safeName
	if _, err := h.storage.Upload(r.Context(), storageKey, file, storedContentType(safeName)); err != nil {
		respondUploadError(w, err)
		return "", err
	}

	return safeName, nil
}

func (h *Handler) ServePublicObject(w http.ResponseWriter, r *http.Request) {
	name := r.PathValue("name")
	h.serveScopedObject(w, r, "public", name)
}

func (h *Handler) ServeSignedPrivate(w http.ResponseWriter, r *http.Request) {
	uri := strings.TrimSpace(r.URL.Query().Get("uri"))
	expiresRaw := strings.TrimSpace(r.URL.Query().Get("expires"))
	sig := strings.TrimSpace(r.URL.Query().Get("sig"))

	if uri == "" || expiresRaw == "" || sig == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "uri, expires, and sig are required")
		return
	}
	if !strings.HasPrefix(uri, signing.PrivateURIPrefix) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid uri")
		return
	}
	if h.cfg.SigningSecret == "" {
		httputil.WriteErr(w, http.StatusInternalServerError, "signing secret not configured")
		return
	}

	expiresAt, err := strconv.ParseInt(expiresRaw, 10, 64)
	if err != nil {
		httputil.WriteErr(w, http.StatusForbidden, "expired or invalid signature")
		return
	}
	now := time.Now().Unix()
	previousNotAfter, err := h.cfg.PreviousSigningSecretNotAfter(now)
	if err != nil {
		httputil.WriteErr(w, http.StatusInternalServerError, "signing configuration invalid")
		return
	}

	valid, err := signing.VerifyPrivateURI(
		h.cfg.SigningSecret,
		h.cfg.SigningSecretPrev,
		previousNotAfter,
		uri,
		expiresAt,
		now,
		sig,
	)
	if err != nil {
		httputil.WriteErr(w, http.StatusInternalServerError, "signature check failed")
		return
	}
	if !valid {
		httputil.WriteErr(w, http.StatusForbidden, "expired or invalid signature")
		return
	}

	name := strings.TrimPrefix(uri, signing.PrivateURIPrefix)
	h.serveScopedObject(w, r, "private", name)
}

func (h *Handler) serveScopedObject(w http.ResponseWriter, r *http.Request, scope, name string) {
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		httputil.WriteErr(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}
	safe := SafeFilenameForPath(name)
	if safe == "" || safe != name {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}

	key := scope + "/" + safe
	ext := strings.ToLower(filepath.Ext(safe))
	_, hasMediaType := lessonMediaMimeByExt[ext]
	isMedia := scope == "public" && hasMediaType
	byteRange := strings.TrimSpace(r.Header.Get("Range"))
	rangeRequest := isMedia && r.Method == http.MethodGet && byteRange != "" && r.Header.Get("If-Range") == ""
	if rangeRequest && !singleByteRange.MatchString(byteRange) {
		httputil.WriteErr(w, http.StatusRequestedRangeNotSatisfiable, "invalid byte range")
		return
	}
	if rangeRequest {
		if ranged, ok := h.storage.(storage.RangeDownloader); ok {
			rc, contentRange, length, err := ranged.DownloadRange(r.Context(), key, byteRange)
			if errors.Is(err, storage.ErrInvalidRange) {
				httputil.WriteErr(w, http.StatusRequestedRangeNotSatisfiable, "invalid byte range")
				return
			}
			if err != nil {
				respondDownloadError(w, key, err)
				return
			}
			defer rc.Close()
			w.Header().Set("Content-Disposition", "inline; filename=\""+SanitizeContentDispositionFilename(safe)+"\"")
			setBlobHeaders(w, safe)
			w.Header().Set("Accept-Ranges", "bytes")
			w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
			w.Header().Set("Content-Range", contentRange)
			w.Header().Set("Content-Length", strconv.FormatInt(length, 10))
			w.WriteHeader(http.StatusPartialContent)
			if r.Method != http.MethodHead {
				_, _ = io.Copy(w, rc)
			}
			return
		}
	}
	rc, err := h.openDownload(w, r, key)
	if err != nil {
		respondDownloadError(w, key, err)
		return
	}
	defer rc.Close()
	disposition := "attachment"
	if inlineSafeExt[ext] {
		disposition = "inline"
	}
	w.Header().Set("Content-Disposition", disposition+"; filename=\""+SanitizeContentDispositionFilename(safe)+"\"")
	setBlobHeaders(w, safe)
	if scope == "public" {
		// Every public name is a fresh uuid that is never written again, so an
		// image or PDF is as immutable as a lesson video.
		w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
	} else {
		w.Header().Set("Cache-Control", "private, no-store")
	}
	if isMedia {
		w.Header().Set("Accept-Ranges", "bytes")
		if seeker, ok := rc.(io.ReadSeeker); ok {
			if r.Method == http.MethodHead {
				if size, err := seeker.Seek(0, io.SeekEnd); err == nil {
					w.Header().Set("Content-Length", strconv.FormatInt(size, 10))
				}
				return
			}
			http.ServeContent(w, r, safe, time.Time{}, seeker)
			return
		}
	}
	if r.Method == http.MethodHead {
		return
	}
	if _, err := io.Copy(w, rc); err != nil {
		return
	}
}

func (h *Handler) openDownload(w http.ResponseWriter, r *http.Request, key string) (io.ReadCloser, error) {
	if r.Method == http.MethodHead {
		if metadata, ok := h.storage.(interface {
			ObjectSize(context.Context, string) (int64, error)
		}); ok {
			length, err := metadata.ObjectSize(r.Context(), key)
			if err != nil {
				return nil, err
			}
			w.Header().Set("Content-Length", strconv.FormatInt(length, 10))
			return http.NoBody, nil
		}
	}
	return h.storage.Download(r.Context(), key)
}

func setBlobHeaders(w http.ResponseWriter, filename string) {
	ext := strings.ToLower(filepath.Ext(filename))
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("Content-Security-Policy", "default-src 'none'; sandbox")
	if !inlineSafeExt[ext] {
		w.Header().Set("Content-Type", "application/octet-stream")
		return
	}
	w.Header().Set("Content-Type", contentTypeForExt(ext))
}

func contentTypeForExt(ext string) string {
	ct := lessonMediaMimeByExt[ext]
	if ct == "" {
		ct = mime.TypeByExtension(ext)
	}
	if ct == "" {
		ct = "application/octet-stream"
	}
	return ct
}

// storedContentType is the type an object is stored with. It comes from the
// name, never the caller's Content-Type: S3 serves an object with its stored
// type, so a "x.png" body labelled text/html would render as HTML on the
// bucket origin. Anything a browser should not render in place is stored as
// octet-stream; this service's own GETs still set the type from the name.
func storedContentType(name string) string {
	ext := strings.ToLower(filepath.Ext(name))
	if !inlineSafeExt[ext] {
		return "application/octet-stream"
	}
	return contentTypeForExt(ext)
}

func tenantKeyAllowed(ctx context.Context, key string) bool {
	tenant, ok := auth.TenantFromContext(ctx)
	if !ok {
		return false
	}
	if key == tenant || strings.HasPrefix(key, tenant+"/") {
		return true
	}
	return false
}

func enforceTenantHeader(w http.ResponseWriter, r *http.Request, tenantID string) bool {
	scopeTenant, ok := auth.TenantFromContext(r.Context())
	if !ok {
		httputil.WriteErr(w, http.StatusBadRequest, "tenant header required")
		return false
	}
	if tenantID != scopeTenant {
		httputil.WriteErr(w, http.StatusForbidden, "tenant mismatch")
		return false
	}
	return true
}

func (h *Handler) UploadFile(w http.ResponseWriter, r *http.Request) {
	if r.ContentLength > h.cfg.MaxBytes() {
		httputil.WriteErr(w, http.StatusRequestEntityTooLarge, "file too large")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, h.cfg.MaxBytes())

	contentType := r.Header.Get("Content-Type")
	mediaType, _, _ := mime.ParseMediaType(strings.TrimSpace(contentType))
	mediaType = strings.ToLower(strings.TrimSpace(mediaType))
	var reader io.ReadCloser = r.Body
	var originalName string
	var tenantID, companyID, pluginID string

	if mediaType == "multipart/form-data" || strings.HasPrefix(strings.ToLower(strings.TrimSpace(contentType)), "multipart/form-data") {
		if err := r.ParseMultipartForm(multipartMemoryLimit); err != nil { // #nosec G120 -- MaxBytesReader above hard-limits the request body.
			var maxErr *http.MaxBytesError
			if errors.As(err, &maxErr) {
				httputil.WriteErr(w, http.StatusRequestEntityTooLarge, "file too large")
			} else {
				httputil.WriteErr(w, http.StatusBadRequest, "invalid multipart form")
			}
			return
		}
		if r.MultipartForm != nil {
			defer r.MultipartForm.RemoveAll()
		}
		file, header, err := r.FormFile("file")
		if err != nil {
			httputil.WriteErr(w, http.StatusBadRequest, "missing file")
			return
		}
		defer file.Close()
		reader = file
		originalName = header.Filename
		tenantID = strings.TrimSpace(r.FormValue("tenant_id"))
		companyID = strings.TrimSpace(r.FormValue("company_id"))
		pluginID = strings.TrimSpace(r.FormValue("plugin_id"))
	} else if mediaType == "application/json" || strings.HasPrefix(strings.ToLower(strings.TrimSpace(contentType)), "application/json") {
		httputil.WriteErr(w, http.StatusBadRequest, "json upload requires multipart file field")
		return
	} else {
		query := r.URL.Query()
		tenantID = strings.TrimSpace(query.Get("tenant_id"))
		companyID = strings.TrimSpace(query.Get("company_id"))
		pluginID = strings.TrimSpace(query.Get("plugin_id"))
	}

	if tenantID == "" {
		if scopeTenant, ok := auth.TenantFromContext(r.Context()); ok {
			tenantID = scopeTenant
		}
	}
	if tenantID == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "tenant_id is required")
		return
	}
	if scopeTenant, ok := auth.TenantFromContext(r.Context()); ok && tenantID != scopeTenant {
		httputil.WriteErr(w, http.StatusForbidden, "tenant mismatch")
		return
	}
	if !SafePathSegment(tenantID) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid tenant_id")
		return
	}
	if companyID != "" && !SafePathSegment(companyID) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid company_id")
		return
	}
	if pluginID != "" && !SafePathSegment(pluginID) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid plugin_id")
		return
	}

	key := buildFileKey(tenantID, companyID, pluginID, originalName)
	url, err := h.storage.Upload(r.Context(), key, reader, storedContentType(key))
	if err != nil {
		respondUploadError(w, err)
		return
	}
	// Local storage names its own /uploads/<tenant>/… path, which no route
	// serves; tenant files are read back through the tenant-scoped API.
	if h.cfg.StorageProvider != "s3" {
		url = "/v1/files/" + key
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]string{"key": key, "url": url})
}

func safeObjectKey(key string) bool {
	if key == "" || len(key) > maxFileKeyLen || strings.Contains(key, "\\") || strings.HasPrefix(key, "/") || strings.HasSuffix(key, "/") {
		return false
	}
	for _, r := range key {
		if r < 0x20 || r == 0x7f {
			return false
		}
	}
	for _, seg := range strings.Split(key, "/") {
		if seg == "" || seg == "." || seg == ".." {
			return false
		}
	}
	return true
}

func (h *Handler) DownloadFile(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		httputil.WriteErr(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}
	key := r.PathValue("key")
	if !safeObjectKey(key) {
		httputil.WriteErr(w, http.StatusForbidden, "invalid key")
		return
	}
	if !tenantKeyAllowed(r.Context(), key) {
		httputil.WriteErr(w, http.StatusForbidden, "forbidden")
		return
	}

	rc, err := h.openDownload(w, r, key)
	if err != nil {
		respondDownloadError(w, key, err)
		return
	}
	defer rc.Close()

	setBlobHeaders(w, path.Base(key))
	w.Header().Set("Content-Disposition", "attachment; filename=\""+SanitizeContentDispositionFilename(path.Base(key))+"\"")
	if r.Method == http.MethodHead {
		return
	}
	if _, err := io.Copy(w, rc); err != nil {
		return
	}
}

// DeleteFile removes one tenant file (erasure, orphan cleanup). Deleting a
// key that is already gone succeeds, so a retried erasure is not an error.
func (h *Handler) DeleteFile(w http.ResponseWriter, r *http.Request) {
	key := r.PathValue("key")
	if !safeObjectKey(key) {
		httputil.WriteErr(w, http.StatusForbidden, "invalid key")
		return
	}
	// A file lives under its tenant; the bare tenant prefix is not one.
	if !tenantKeyAllowed(r.Context(), key) || !strings.Contains(key, "/") {
		httputil.WriteErr(w, http.StatusForbidden, "forbidden")
		return
	}
	h.deleteObject(w, r, key)
}

func (h *Handler) DeletePluginAsset(w http.ResponseWriter, r *http.Request) {
	tenantID := r.PathValue("tenantId")
	pluginID := r.PathValue("pluginId")
	filename := r.PathValue("filename")
	if !SafePathSegment(tenantID) || !SafePathSegment(pluginID) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid tenant or plugin id")
		return
	}
	if !enforceTenantHeader(w, r, tenantID) {
		return
	}
	safeName := SafeFilenameForPath(filename)
	if safeName == "" || safeName != filename {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid filename")
		return
	}
	h.deleteObject(w, r, path.Join(tenantID, "plugins", pluginID, safeName))
}

func (h *Handler) deleteObject(w http.ResponseWriter, r *http.Request, key string) {
	if err := h.storage.Delete(r.Context(), key); err != nil && !errors.Is(err, storage.ErrNotFound) {
		slog.Error("media: delete failed", "key", key, "error", err)
		httputil.WriteErr(w, http.StatusBadGateway, "storage unavailable")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *Handler) PutPluginAsset(w http.ResponseWriter, r *http.Request) {
	tenantID := r.PathValue("tenantId")
	pluginID := r.PathValue("pluginId")
	filename := r.PathValue("filename")

	if !SafePathSegment(tenantID) || !SafePathSegment(pluginID) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid tenant or plugin id")
		return
	}
	if !enforceTenantHeader(w, r, tenantID) {
		return
	}
	safeName := SafeFilenameForPath(filename)
	if safeName == "" || safeName != filename {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid filename")
		return
	}

	if r.ContentLength > h.cfg.MaxBytes() {
		httputil.WriteErr(w, http.StatusRequestEntityTooLarge, "file too large")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, h.cfg.MaxBytes())

	key := path.Join(tenantID, "plugins", pluginID, safeName)
	if _, err := h.storage.Upload(r.Context(), key, r.Body, storedContentType(safeName)); err != nil {
		respondUploadError(w, err)
		return
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]string{"key": key})
}

func (h *Handler) GetPluginAsset(w http.ResponseWriter, r *http.Request) {
	tenantID := r.PathValue("tenantId")
	pluginID := r.PathValue("pluginId")
	filename := r.PathValue("filename")

	if !SafePathSegment(tenantID) || !SafePathSegment(pluginID) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid tenant or plugin id")
		return
	}
	if !enforceTenantHeader(w, r, tenantID) {
		return
	}
	safeName := SafeFilenameForPath(filename)
	if safeName == "" || safeName != filename {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}

	key := path.Join(tenantID, "plugins", pluginID, safeName)
	rc, err := h.openDownload(w, r, key)
	if err != nil {
		respondDownloadError(w, key, err)
		return
	}
	defer rc.Close()

	disposition := "attachment"
	if inlineSafeExt[strings.ToLower(filepath.Ext(safeName))] {
		disposition = "inline"
	}
	w.Header().Set("Content-Disposition", disposition+"; filename=\""+SanitizeContentDispositionFilename(safeName)+"\"")
	setBlobHeaders(w, safeName)
	if r.Method == http.MethodHead {
		return
	}
	if _, err := io.Copy(w, rc); err != nil {
		return
	}
}

func buildFileKey(tenantID, companyID, pluginID, originalName string) string {
	parts := []string{tenantID}
	if companyID != "" {
		parts = append(parts, companyID)
	}
	if pluginID != "" {
		parts = append(parts, "plugins", pluginID)
	}
	key := path.Join(parts...)
	key = path.Join(key, uuid.New().String())
	if ext := path.Ext(originalName); storableExt.MatchString(ext) {
		key += ext
	}
	return key
}

// storableExt is an extension the key may keep. The URL handed back is the key
// itself, so anything that is not a plain URL path character ("cv.pdf?v=1")
// named another key and the stored file could not be read back through it.
var storableExt = regexp.MustCompile(`^\.[A-Za-z0-9]{1,9}$`)

// respondDownloadError keeps 404 for a missing object and reports a storage
// backend failure as one, so an S3 outage is not mistaken for missing files.
func respondDownloadError(w http.ResponseWriter, key string, err error) {
	if errors.Is(err, storage.ErrNotFound) {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	slog.Error("media: download failed", "key", key, "error", err)
	httputil.WriteErr(w, http.StatusBadGateway, "storage unavailable")
}

// respondUploadError answers 413 when the body ran past MaxBytesReader mid
// stream (no Content-Length up front), not a generic 500.
func respondUploadError(w http.ResponseWriter, err error) {
	var maxErr *http.MaxBytesError
	if errors.As(err, &maxErr) {
		httputil.WriteErr(w, http.StatusRequestEntityTooLarge, "file too large")
		return
	}
	slog.Error("media: upload failed", "error", err)
	httputil.WriteErr(w, http.StatusInternalServerError, "upload failed")
}
