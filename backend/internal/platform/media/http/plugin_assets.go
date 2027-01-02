package http

import (
	"errors"
	"io"
	"log/slog"
	"net/http"
	"path"
	"path/filepath"
	"regexp"
	"strings"

	"github.com/google/uuid"

	"github.com/LinearBits/linear-bits/internal/platform/media/storage"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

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
		respondUploadError(w, r, err)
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
		respondDownloadError(w, r, key, err)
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
	if ext := strings.ToLower(path.Ext(originalName)); storableExt.MatchString(ext) {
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
func respondDownloadError(w http.ResponseWriter, r *http.Request, key string, err error) {
	if httputil.IsRequestCanceled(r, err) {
		return
	}
	if errors.Is(err, storage.ErrNotFound) {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	slog.Error("media: download failed", "key", key, "error", err)
	httputil.WriteErr(w, http.StatusBadGateway, "storage unavailable")
}

// respondUploadError answers 413 when the body ran past MaxBytesReader mid
// stream (no Content-Length up front), not a generic 500.
func respondUploadError(w http.ResponseWriter, r *http.Request, err error) {
	if httputil.IsRequestCanceled(r, err) {
		return
	}
	var maxErr *http.MaxBytesError
	if errors.As(err, &maxErr) {
		httputil.WriteErr(w, http.StatusRequestEntityTooLarge, "file too large")
		return
	}
	slog.Error("media: upload failed", "error", err)
	httputil.WriteErr(w, http.StatusInternalServerError, "upload failed")
}
