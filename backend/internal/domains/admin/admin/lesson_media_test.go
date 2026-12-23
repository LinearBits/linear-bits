package admin

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type lessonMediaTestStore struct {
	key  string
	mime string
	data []byte
}

func (s *lessonMediaTestStore) Upload(_ context.Context, key string, reader io.Reader, contentType string) (string, error) {
	s.key = key
	s.mime = contentType
	var err error
	s.data, err = io.ReadAll(reader)
	return "/uploads/" + key, err
}

func lessonMediaMux(auth Authenticator, store LessonMediaStorage) *http.ServeMux {
	h := NewHandler(closedTestDB(), nil, nil, nil, auth, WithLessonMediaStorage(store))
	mux := http.NewServeMux()
	h.Register(mux)
	return mux
}

func uploadLessonMedia(mux *http.ServeMux, contentType, name string, body []byte) *httptest.ResponseRecorder {
	req := httptest.NewRequest(http.MethodPost, "/api/admin/lesson-media?name="+name, bytes.NewReader(body))
	req.Header.Set("Content-Type", contentType)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	return rec
}

func TestLessonMediaUploadAcceptsOnlyRecognisedFormats(t *testing.T) {
	mp4 := []byte{0, 0, 0, 16, 'f', 't', 'y', 'p', 'i', 's', 'o', 'm', 0, 0, 0, 0}
	cases := []struct {
		name, contentType, wantMime string
		data                        []byte
	}{
		{"clip.mp4", "video/mp4", "video/mp4", mp4},
		{"clip.webm", "video/webm", "video/webm", []byte{0x1a, 0x45, 0xdf, 0xa3, 0x42, 0x82, 0x84, 'w', 'e', 'b', 'm'}},
		{"sound.mp3", "audio/mpeg", "audio/mpeg", []byte{'I', 'D', '3', 4, 0, 0, 0, 0, 0, 0, 0xff, 0xfb, 0x90, 0x64}},
		{"sound.m4a", "audio/x-m4a", "audio/mp4", mp4},
		{"sound.ogg", "audio/ogg", "audio/ogg", []byte{'O', 'g', 'g', 'S', 0, 1}},
		{"sound.wav", "audio/x-wav", "audio/wav", []byte("RIFF0000WAVEdata")},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			store := &lessonMediaTestStore{}
			mux := lessonMediaMux(roleAuth{role: identitykit.RoleEditor, email: "editor@linearbits.com"}, store)
			rec := uploadLessonMedia(mux, tc.contentType, tc.name, tc.data)
			if rec.Code != http.StatusCreated {
				t.Fatalf("status %d: %s", rec.Code, rec.Body.String())
			}
			var payload struct {
				Media struct {
					Src   string `json:"src"`
					Mime  string `json:"mime"`
					Bytes int64  `json:"bytes"`
				} `json:"media"`
			}
			if err := json.Unmarshal(rec.Body.Bytes(), &payload); err != nil {
				t.Fatal(err)
			}
			if payload.Media.Src != "/uploads/"+store.key || !strings.HasPrefix(store.key, "public/") ||
				payload.Media.Mime != tc.wantMime || store.mime != tc.wantMime ||
				payload.Media.Bytes != int64(len(tc.data)) || !bytes.Equal(store.data, tc.data) {
				t.Fatalf("payload=%+v store=%+v", payload, store)
			}
		})
	}
}

func TestLessonMediaUploadRequiresContentEditAndValidBytes(t *testing.T) {
	validMP4 := []byte{0, 0, 0, 16, 'f', 't', 'y', 'p', 'i', 's', 'o', 'm', 0, 0, 0, 0}
	for _, tc := range []struct {
		name, role, mime, file string
		data                   []byte
		want                   int
	}{
		{"support denied", identitykit.RoleSupport, "video/mp4", "clip.mp4", validMP4, http.StatusForbidden},
		{"unsupported type", identitykit.RoleEditor, "text/html", "clip.html", []byte("<script>"), http.StatusUnsupportedMediaType},
		{"wrong signature", identitykit.RoleEditor, "video/mp4", "clip.mp4", []byte("<script>"), http.StatusBadRequest},
		{"spoofed mp3 id3", identitykit.RoleEditor, "audio/mpeg", "clip.mp3", []byte("ID3<script>alert(1)</script>"), http.StatusBadRequest},
		{"spoofed webm text", identitykit.RoleEditor, "video/webm", "clip.webm", []byte("\x1a\x45\xdf\xa3<script>webm</script>"), http.StatusBadRequest},
		{"wrong extension", identitykit.RoleEditor, "video/mp4", "clip.wav", validMP4, http.StatusBadRequest},
		{"empty", identitykit.RoleEditor, "video/mp4", "clip.mp4", nil, http.StatusBadRequest},
	} {
		t.Run(tc.name, func(t *testing.T) {
			store := &lessonMediaTestStore{}
			mux := lessonMediaMux(roleAuth{role: tc.role, email: "staff@linearbits.com"}, store)
			rec := uploadLessonMedia(mux, tc.mime, tc.file, tc.data)
			if rec.Code != tc.want || store.key != "" {
				t.Fatalf("status=%d body=%s key=%q", rec.Code, rec.Body.String(), store.key)
			}
		})
	}
}

func TestLessonMediaUploadHonoursConfiguredLowerCap(t *testing.T) {
	t.Setenv("FILE_UPLOAD_MAX_MB", "1")
	store := &lessonMediaTestStore{}
	mux := lessonMediaMux(roleAuth{role: identitykit.RoleEditor, email: "editor@linearbits.com"}, store)
	data := append([]byte("ID3"), bytes.Repeat([]byte("a"), 1<<20)...)
	for _, contentLength := range []int64{int64(len(data)), -1} {
		req := httptest.NewRequest(http.MethodPost, "/api/admin/lesson-media?name=sound.mp3", bytes.NewReader(data))
		req.Header.Set("Content-Type", "audio/mpeg")
		req.ContentLength = contentLength
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)
		if rec.Code != http.StatusRequestEntityTooLarge || store.key != "" {
			t.Fatalf("contentLength=%d status=%d body=%s key=%q", contentLength, rec.Code, rec.Body.String(), store.key)
		}
	}
}

func TestLessonMediaUploadRejectsWhenPublicMediaStorageIsUnmounted(t *testing.T) {
	mux := lessonMediaMux(roleAuth{role: identitykit.RoleEditor, email: "editor@linearbits.com"}, nil)
	rec := uploadLessonMedia(mux, "audio/mpeg", "sound.mp3", []byte("ID3test"))
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
}

func TestLessonMediaUploadRequiresDurableStorageWhenHosted(t *testing.T) {
	t.Setenv("APP_ENV", "production")
	store := &lessonMediaTestStore{}
	mux := lessonMediaMux(roleAuth{role: identitykit.RoleEditor, email: "editor@linearbits.com"}, store)
	rec := uploadLessonMedia(mux, "audio/mpeg", "sound.mp3", []byte("ID3test"))
	if rec.Code != http.StatusServiceUnavailable || store.key != "" {
		t.Fatalf("status=%d body=%s key=%q", rec.Code, rec.Body.String(), store.key)
	}
}
