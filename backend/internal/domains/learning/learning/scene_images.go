package learning

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/binary"
	"encoding/hex"
	"errors"
	"fmt"
	"image"
	_ "image/jpeg" // registers the JPEG header decoder for image.DecodeConfig
	_ "image/png"  // registers the PNG header decoder for image.DecodeConfig
	"io"
	"mime"
	"net/http"
	"regexp"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/shared/httputil"
)

// Admin-uploaded Scene Book artwork (migration 249).
//
// The embedded book only knows the images a developer exported with it, so an
// operator could reuse a picture but never publish a new one. Uploads land in
// memory_scene_images, content-addressed by sha256, and are served from
// memorySceneImageRoutePrefix. A scene stores the root-relative src; clients
// resolve it against their API base, which keeps one stored value correct in
// every environment.

const (
	memorySceneImageRoutePrefix = "/api/learn/scene-images/"
	// Mirrors memory_scene_images_size_check. The console converts to WebP
	// before sending, so real uploads sit around 100-300 KB; the ceiling is for
	// the original file when the browser cannot encode WebP.
	maxMemorySceneImageBytes = 6 << 20
	minMemorySceneImageSide  = 64
	maxMemorySceneImageSide  = 8192
	maxMemorySceneImageName  = 200
	// The picker lists the newest uploads first. The table is admin-written
	// and small, but the list response must stay bounded regardless.
	memorySceneImageListLimit = 200
)

var (
	errMemorySceneImageNotFound = errors.New("scene image not found")
	memorySceneImageFilePattern = regexp.MustCompile(`^([0-9a-f]{64})\.(webp|png|jpg)$`)
	memorySceneImageExtByMime   = map[string]string{
		"image/webp": "webp",
		"image/png":  "png",
		"image/jpeg": "jpg",
	}
)

type memorySceneImage struct {
	SHA256   string
	Mime     string
	Width    int
	Height   int
	ByteSize int
	// Data is populated by GetMemorySceneImage only; list and metadata reads
	// never pull the bytea.
	Data           []byte
	OriginalName   *string
	CreatedAt      time.Time
	CreatedByID    *string
	CreatedByEmail *string
}

func (img memorySceneImage) src() string {
	return memorySceneImageRoutePrefix + img.SHA256 + "." + memorySceneImageExtByMime[img.Mime]
}

// memorySceneImageStore is optional on the learning repository, like every
// other feature store: a handler without it answers 503 rather than panicking.
type memorySceneImageStore interface {
	SaveMemorySceneImage(
		ctx context.Context, image memorySceneImage, audit memorySceneAuditContext,
	) (saved memorySceneImage, created bool, err error)
	GetMemorySceneImage(ctx context.Context, sha256 string) (memorySceneImage, error)
	MemorySceneImageMeta(ctx context.Context, sha256 string) (memorySceneImage, error)
	ListMemorySceneImages(ctx context.Context, limit int) ([]memorySceneImage, error)
}

// adminMemorySceneUpload is one uploaded image as the console's picker sees it.
type adminMemorySceneUpload struct {
	Src       string    `json:"src"`
	Label     string    `json:"label"`
	Mime      string    `json:"mime"`
	Width     int       `json:"width"`
	Height    int       `json:"height"`
	Bytes     int       `json:"bytes"`
	CreatedAt time.Time `json:"createdAt"`
	CreatedBy *string   `json:"createdBy,omitempty"`
}

func adminMemorySceneUploadFor(img memorySceneImage) adminMemorySceneUpload {
	label := "Uploaded image"
	if img.OriginalName != nil && strings.TrimSpace(*img.OriginalName) != "" {
		label = *img.OriginalName
	}
	createdBy := img.CreatedByEmail
	if createdBy == nil {
		createdBy = img.CreatedByID
	}
	return adminMemorySceneUpload{
		Src: img.src(), Label: label, Mime: img.Mime, Width: img.Width, Height: img.Height,
		Bytes: img.ByteSize, CreatedAt: img.CreatedAt, CreatedBy: createdBy,
	}
}

// parseMemorySceneImageSrc recognises the root-relative src of an uploaded
// image and returns its hash and extension.
func parseMemorySceneImageSrc(src string) (hash string, ext string, ok bool) {
	file, found := strings.CutPrefix(src, memorySceneImageRoutePrefix)
	if !found {
		return "", "", false
	}
	match := memorySceneImageFilePattern.FindStringSubmatch(file)
	if match == nil {
		return "", "", false
	}
	return match[1], match[2], true
}

// uploadedMemorySceneImageExists confirms an uploaded src names a stored image
// of the matching type. A catalog src (anything else) is not its business.
func (h *Handler) uploadedMemorySceneImageExists(
	ctx context.Context, src string,
) (uploaded bool, exists bool, err error) {
	hash, ext, ok := parseMemorySceneImageSrc(src)
	if !ok {
		return false, false, nil
	}
	store, ok := h.repo.(memorySceneImageStore)
	if !ok {
		return true, false, errors.New("scene image storage unavailable")
	}
	meta, err := store.MemorySceneImageMeta(ctx, hash)
	if errors.Is(err, errMemorySceneImageNotFound) {
		return true, false, nil
	}
	if err != nil {
		return true, false, err
	}
	return true, memorySceneImageExtByMime[meta.Mime] == ext, nil
}

// normalizeMemorySceneImageMime accepts the three formats the table allows and
// nothing else; parameters such as a charset are ignored.
func normalizeMemorySceneImageMime(contentType string) string {
	mediaType, _, err := mime.ParseMediaType(contentType)
	if err != nil {
		return ""
	}
	mediaType = strings.ToLower(mediaType)
	if _, ok := memorySceneImageExtByMime[mediaType]; !ok {
		return ""
	}
	return mediaType
}

// inspectMemorySceneImage verifies the bytes are the declared format and reads
// the pixel size from the header. It never decodes the picture: a header read
// is enough to reject a mislabelled or truncated file, and decoding a large
// PNG would allocate tens of megabytes per request.
func inspectMemorySceneImage(mimeType string, data []byte) (width int, height int, err error) {
	if len(data) == 0 {
		return 0, 0, errors.New("the image is empty")
	}
	if sniffed := http.DetectContentType(data); sniffed != mimeType {
		return 0, 0, fmt.Errorf("the file is not a valid %s image", memorySceneImageExtByMime[mimeType])
	}
	switch mimeType {
	case "image/webp":
		width, height, err = webpDimensions(data)
	default:
		var cfg image.Config
		var format string
		cfg, format, err = image.DecodeConfig(bytes.NewReader(data))
		if err == nil && "image/"+format != mimeType {
			err = fmt.Errorf("image header is %s, not %s", format, mimeType)
		}
		width, height = cfg.Width, cfg.Height
	}
	if err != nil {
		return 0, 0, fmt.Errorf("the image could not be read: %w", err)
	}
	if width < minMemorySceneImageSide || height < minMemorySceneImageSide ||
		width > maxMemorySceneImageSide || height > maxMemorySceneImageSide {
		return 0, 0, fmt.Errorf(
			"scene images must be %d-%d pixels on each side (got %dx%d)",
			minMemorySceneImageSide, maxMemorySceneImageSide, width, height,
		)
	}
	return width, height, nil
}

// webpDimensions reads the canvas size of a RIFF/WebP file from whichever of
// the three bitstream headers it opens with: VP8X (extended), VP8 (lossy) or
// VP8L (lossless). The standard library has no WebP decoder.
func webpDimensions(data []byte) (int, int, error) {
	if len(data) < 30 || string(data[0:4]) != "RIFF" || string(data[8:12]) != "WEBP" {
		return 0, 0, errors.New("missing RIFF/WEBP header")
	}
	riffSize := binary.LittleEndian.Uint32(data[4:8])
	riffEnd := uint64(riffSize) + 8
	if riffSize < 17 || riffEnd > uint64(len(data)) {
		return 0, 0, errors.New("truncated WebP file")
	}
	chunkSize := binary.LittleEndian.Uint32(data[16:20])
	chunkEnd := uint64(20) + uint64(chunkSize)
	if chunkEnd > riffEnd || chunkEnd > uint64(len(data)) {
		return 0, 0, errors.New("truncated WebP chunk")
	}
	switch string(data[12:16]) {
	case "VP8X":
		if chunkSize < 10 {
			return 0, 0, errors.New("truncated VP8X chunk")
		}
		width := 1 + (int(data[24]) | int(data[25])<<8 | int(data[26])<<16)
		height := 1 + (int(data[27]) | int(data[28])<<8 | int(data[29])<<16)
		return width, height, nil
	case "VP8 ":
		if chunkSize < 10 {
			return 0, 0, errors.New("truncated VP8 chunk")
		}
		// Bit 0 of the 3-byte frame tag is 0 for key frames and 1 for interframes.
		if data[20]&0x01 != 0 || data[23] != 0x9d || data[24] != 0x01 || data[25] != 0x2a {
			return 0, 0, errors.New("missing VP8 key frame")
		}
		width := int(binary.LittleEndian.Uint16(data[26:28]) & 0x3fff)
		height := int(binary.LittleEndian.Uint16(data[28:30]) & 0x3fff)
		return width, height, nil
	case "VP8L":
		if chunkSize < 5 {
			return 0, 0, errors.New("truncated VP8L chunk")
		}
		if data[20] != 0x2f {
			return 0, 0, errors.New("missing VP8L signature")
		}
		bits := binary.LittleEndian.Uint32(data[21:25])
		return int(bits&0x3fff) + 1, int((bits>>14)&0x3fff) + 1, nil
	}
	return 0, 0, errors.New("unknown WebP bitstream")
}

// sanitizeMemorySceneImageName keeps the uploaded file name as a picker label:
// printable characters only, bounded, and nil when nothing is left.
func sanitizeMemorySceneImageName(raw string) *string {
	cleaned := strings.Map(func(r rune) rune {
		if unicode.IsControl(r) || r == utf8.RuneError {
			return -1
		}
		return r
	}, strings.TrimSpace(raw))
	cleaned = strings.TrimSpace(cleaned)
	if utf8.RuneCountInString(cleaned) > maxMemorySceneImageName {
		cleaned = string([]rune(cleaned)[:maxMemorySceneImageName])
	}
	if cleaned == "" {
		return nil
	}
	return &cleaned
}

// handleUploadAdminMemorySceneImage stores one image and answers with the src a
// scene write can reference. The body is the raw file with its own
// Content-Type; the optional ?name= becomes the picker label.
func (h *Handler) handleUploadAdminMemorySceneImage(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.memorySceneAdmin(w, r, false)
	if !ok {
		return
	}
	mimeType := normalizeMemorySceneImageMime(r.Header.Get("Content-Type"))
	if mimeType == "" {
		httputil.WriteErr(w, http.StatusUnsupportedMediaType, "scene images must be WebP, PNG, or JPEG")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, maxMemorySceneImageBytes)
	data, err := io.ReadAll(r.Body)
	if err != nil {
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			httputil.WriteErr(w, http.StatusRequestEntityTooLarge, "scene images must be 6 MB or smaller")
			return
		}
		httputil.WriteErr(w, http.StatusBadRequest, "the image upload could not be read")
		return
	}
	width, height, err := inspectMemorySceneImage(mimeType, data)
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	store, ok := storeOrUnavailable[memorySceneImageStore](h, w, "scene image storage unavailable")
	if !ok {
		return
	}
	sum := sha256.Sum256(data)
	saved, created, err := store.SaveMemorySceneImage(r.Context(), memorySceneImage{
		SHA256: hex.EncodeToString(sum[:]), Mime: mimeType, Width: width, Height: height,
		ByteSize: len(data), Data: data,
		OriginalName: sanitizeMemorySceneImageName(r.URL.Query().Get("name")),
	}, memorySceneAuditContextFor(actor, r))
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "save scene image failed")
		return
	}
	status := http.StatusCreated
	if !created {
		status = http.StatusOK
	}
	w.Header().Set("Cache-Control", "private, no-store")
	httputil.WriteJSON(w, status, sceneImageResponse{Image: adminMemorySceneUploadFor(saved)})
}

// handleGetSceneImage serves uploaded artwork. It is public on purpose: the
// learner Scene Book is open to every caller, the address is an unguessable
// content hash, and the bytes behind a hash can never change — so the response
// is cacheable forever by browsers and the edge alike.
func (h *Handler) handleGetSceneImage(w http.ResponseWriter, r *http.Request) {
	match := memorySceneImageFilePattern.FindStringSubmatch(r.PathValue("file"))
	if match == nil {
		httputil.WriteErr(w, http.StatusNotFound, "scene image not found")
		return
	}
	store, ok := storeOrUnavailable[memorySceneImageStore](h, w, "scene images unavailable")
	if !ok {
		return
	}
	img, err := store.GetMemorySceneImage(r.Context(), match[1])
	if errors.Is(err, errMemorySceneImageNotFound) ||
		(err == nil && memorySceneImageExtByMime[img.Mime] != match[2]) {
		httputil.WriteErr(w, http.StatusNotFound, "scene image not found")
		return
	}
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "load scene image failed")
		return
	}
	header := w.Header()
	header.Set("Content-Type", img.Mime)
	header.Set("Cache-Control", "public, max-age=31536000, immutable")
	header.Set("ETag", `"`+img.SHA256+`"`)
	// The Scene Book loads this from the learning hub's origin, which in every
	// deployed environment is a different site from the API's.
	header.Set("Cross-Origin-Resource-Policy", "cross-origin")
	header.Set("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; sandbox")
	http.ServeContent(w, r, "", img.CreatedAt, bytes.NewReader(img.Data))
}
