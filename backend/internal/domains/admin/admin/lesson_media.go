package admin

import (
	"bytes"
	"context"
	"encoding/binary"
	"errors"
	"fmt"
	"io"
	"mime"
	"net/http"
	"os"
	"path/filepath"
	"strings"

	"github.com/google/uuid"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	mediaconfig "github.com/LinearBits/linear-bits/internal/platform/media/config"
	"github.com/LinearBits/linear-bits/internal/platform/media/storage"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

const maxLessonMediaBytes int64 = 50 << 20

type LessonMediaStorage interface {
	Upload(context.Context, string, io.Reader, string) (string, error)
}

type lessonMediaFormat struct {
	mime string
	ext  string
}

func lessonMediaFormatFor(raw string) (lessonMediaFormat, bool) {
	mediaType, _, err := mime.ParseMediaType(strings.TrimSpace(raw))
	if err != nil {
		return lessonMediaFormat{}, false
	}
	switch strings.ToLower(mediaType) {
	case "video/mp4":
		return lessonMediaFormat{"video/mp4", ".mp4"}, true
	case "video/webm":
		return lessonMediaFormat{"video/webm", ".webm"}, true
	case "audio/mpeg":
		return lessonMediaFormat{"audio/mpeg", ".mp3"}, true
	case "audio/mp4", "audio/x-m4a":
		return lessonMediaFormat{"audio/mp4", ".m4a"}, true
	case "audio/ogg":
		return lessonMediaFormat{"audio/ogg", ".ogg"}, true
	case "audio/wav", "audio/x-wav":
		return lessonMediaFormat{"audio/wav", ".wav"}, true
	default:
		return lessonMediaFormat{}, false
	}
}

func validLessonMediaSignature(format lessonMediaFormat, data []byte) bool {
	switch format.ext {
	case ".mp4", ".m4a":
		return len(data) >= 12 && binary.BigEndian.Uint32(data[:4]) >= 12 &&
			bytes.Equal(data[4:8], []byte("ftyp"))
	case ".webm":
		return len(data) >= 11 && bytes.Equal(data[:4], []byte{0x1a, 0x45, 0xdf, 0xa3}) &&
			hasEBMLWebMDocType(data[4:])
	case ".mp3":
		return validMP3Signature(data)
	case ".ogg":
		return len(data) >= 5 && bytes.Equal(data[:4], []byte("OggS")) && data[4] == 0
	case ".wav":
		return len(data) >= 12 && bytes.Equal(data[:4], []byte("RIFF")) &&
			binary.LittleEndian.Uint32(data[4:8]) >= 4 &&
			bytes.Equal(data[8:12], []byte("WAVE"))
	default:
		return false
	}
}

func hasEBMLWebMDocType(body []byte) bool {
	// EBML DocType element ID is 0x42 0x82, followed by VINT length (0x84 for 4 bytes) and "webm".
	return bytes.Contains(body, []byte{0x42, 0x82, 0x84, 'w', 'e', 'b', 'm'})
}

func validMP3Signature(data []byte) bool {
	if len(data) >= 10 && bytes.Equal(data[:3], []byte("ID3")) {
		version := data[3]
		revision := data[4]
		return version >= 2 && version <= 4 && revision < 0xff &&
			data[6] < 0x80 && data[7] < 0x80 && data[8] < 0x80 && data[9] < 0x80
	}
	if len(data) >= 4 && data[0] == 0xff && (data[1]&0xe0) == 0xe0 {
		versionBits := data[1] & 0x18
		layerBits := data[1] & 0x06
		bitrateBits := data[2] & 0xf0
		sampleRateBits := data[2] & 0x0c
		return versionBits != 0x08 && layerBits != 0x00 &&
			bitrateBits != 0x00 && bitrateBits != 0xf0 && sampleRateBits != 0x0c
	}
	return false
}

func (h *Handler) handleUploadLessonMedia(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanEditContent)
	if !ok {
		return
	}
	if h.lessonMediaStore == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "media storage unavailable")
		return
	}
	if config.IsProduction() {
		if _, durable := h.lessonMediaStore.(*storage.S3Storage); !durable {
			httputil.WriteErr(w, http.StatusServiceUnavailable, "durable media storage unavailable")
			return
		}
	}
	format, ok := lessonMediaFormatFor(r.Header.Get("Content-Type"))
	if !ok {
		httputil.WriteErr(w, http.StatusUnsupportedMediaType, "use MP4, WebM, MP3, M4A, OGG, or WAV")
		return
	}
	name := strings.TrimSpace(r.URL.Query().Get("name"))
	if name != "" && strings.ToLower(filepath.Ext(name)) != format.ext {
		httputil.WriteErr(w, http.StatusBadRequest, "file name does not match its media type")
		return
	}
	limit := min(maxLessonMediaBytes, mediaconfig.Load().MaxBytes())
	sizeMessage := fmt.Sprintf("media files must be %d MiB or smaller", limit/(1<<20))
	if r.ContentLength > limit {
		httputil.WriteErr(w, http.StatusRequestEntityTooLarge, sizeMessage)
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, limit)
	file, err := os.CreateTemp("", "linear-pad-lesson-media-*")
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "media upload unavailable")
		return
	}
	defer os.Remove(file.Name())
	defer file.Close()
	n, err := io.Copy(file, r.Body)
	if err != nil {
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			httputil.WriteErr(w, http.StatusRequestEntityTooLarge, sizeMessage)
		} else {
			httputil.WriteErr(w, http.StatusBadRequest, "media upload could not be read")
		}
		return
	}
	if n == 0 {
		httputil.WriteErr(w, http.StatusBadRequest, "media file is empty")
		return
	}
	if _, err := file.Seek(0, io.SeekStart); err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "media upload unavailable")
		return
	}
	header := make([]byte, min(n, 4096))
	if _, err := io.ReadFull(file, header); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "media file could not be inspected")
		return
	}
	if !validLessonMediaSignature(format, header) {
		httputil.WriteErr(w, http.StatusBadRequest, "media file does not match its type")
		return
	}
	if _, err := file.Seek(0, io.SeekStart); err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "media upload unavailable")
		return
	}
	fileName := uuid.NewString() + format.ext
	if _, err := h.lessonMediaStore.Upload(r.Context(), "public/"+fileName, file, format.mime); err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "media upload failed")
		return
	}
	h.recordAudit(r.Context(), actor, r, auditEntry{
		Action: auditCreate, Resource: "lesson_media", RecordID: fileName,
		Summary: fmt.Sprintf("Uploaded lesson media %s (%d bytes)", format.mime, n),
	})
	w.Header().Set("Cache-Control", "private, no-store")
	httputil.WriteJSON(w, http.StatusCreated, lessonMediaUploadResponse{
		Media: lessonMediaPayload{
			Src:   "/uploads/public/" + fileName,
			Mime:  format.mime,
			Bytes: n,
		},
	})
}
