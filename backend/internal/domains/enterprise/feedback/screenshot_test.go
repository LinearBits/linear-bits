package feedback

import (
	"bytes"
	"encoding/base64"
	"encoding/binary"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// --- fixtures ---

// The fixtures below carry REAL headers, not just magic bytes: the server reads
// the pixel size straight out of the header, so a payload that only pretends to
// be a picture would be testing the fixture rather than the parser. Each one is
// the smallest valid header for its format, padded to `size`.

const (
	fixtureWidth  = 1440
	fixtureHeight = 900
)

// webpBytes builds a RIFF/WEBP file with a VP8X (extended) chunk, which states
// the canvas size in the header rather than inside a compressed bitstream.
func webpBytes(size int) []byte { return webpBytesSized(size, fixtureWidth, fixtureHeight) }

func webpBytesSized(size, width, height int) []byte {
	if size < 30 {
		size = 30
	}
	b := make([]byte, size)
	copy(b[0:4], "RIFF")
	binary.LittleEndian.PutUint32(b[4:8], uint32(size-8))
	copy(b[8:12], "WEBP")
	copy(b[12:16], "VP8X")
	// Per the WebP container spec, the VP8X chunk payload is always 10 bytes.
	binary.LittleEndian.PutUint32(b[16:20], 10)
	// 4 flag bytes, then canvas width-1 and height-1 as 24-bit little-endian.
	put24(b[24:27], width-1)
	put24(b[27:30], height-1)
	return b
}

func put24(dst []byte, v int) {
	dst[0] = byte(v)
	dst[1] = byte(v >> 8)
	dst[2] = byte(v >> 16)
}

func pngBytes(size int) []byte { return pngBytesSized(size, fixtureWidth, fixtureHeight) }

func pngBytesSized(size, width, height int) []byte {
	if size < 24 {
		size = 24
	}
	b := make([]byte, size)
	copy(b[0:8], "\x89PNG\r\n\x1a\n")
	binary.BigEndian.PutUint32(b[8:12], 13) // IHDR payload length
	copy(b[12:16], "IHDR")
	binary.BigEndian.PutUint32(b[16:20], uint32(width))
	binary.BigEndian.PutUint32(b[20:24], uint32(height))
	return b
}

func jpegBytes(size int) []byte { return jpegBytesSized(size, fixtureWidth, fixtureHeight) }

// jpegBytesSized emits SOI followed by a baseline SOF0 frame header.
func jpegBytesSized(size, width, height int) []byte {
	if size < 21 {
		size = 21
	}
	b := make([]byte, size)
	copy(b[0:4], []byte{0xFF, 0xD8, 0xFF, 0xC0})
	binary.BigEndian.PutUint16(b[4:6], 17) // segment length
	b[6] = 8                               // sample precision
	binary.BigEndian.PutUint16(b[7:9], uint16(height))
	binary.BigEndian.PutUint16(b[9:11], uint16(width))
	b[11] = 3 // component count
	return b
}

func shot(mime string, data []byte) *ScreenshotInput {
	return &ScreenshotInput{
		Data:   base64.StdEncoding.EncodeToString(data),
		Mime:   mime,
		Width:  1440,
		Height: 900,
	}
}

// --- validation ---

func TestNormalizeAcceptsAWebpCapture(t *testing.T) {
	raw := webpBytes(2048)
	out, err := normalize(SubmitInput{
		Kind: "bug", Message: "The panel overlaps the run button.",
		Screenshot: shot("image/webp", raw),
	})
	if err != nil {
		t.Fatalf("normalize: %v", err)
	}
	if out.screenshot == nil {
		t.Fatal("a valid webp capture was dropped")
	}
	if out.screenshot.Mime != "image/webp" {
		t.Fatalf("mime=%q want image/webp", out.screenshot.Mime)
	}
	if !bytes.Equal(out.screenshot.Data, raw) {
		t.Fatal("decoded bytes do not round-trip the base64 payload")
	}
	if out.screenshot.Width != 1440 || out.screenshot.Height != 900 {
		t.Fatalf("size=%dx%d want 1440x900", out.screenshot.Width, out.screenshot.Height)
	}
	// The base64 must not travel past validation.
	if out.Screenshot != nil {
		t.Fatal("normalize kept the base64 payload on the normalized submission")
	}
	if out.screenshotDropped != "" {
		t.Fatalf("drop reason=%q want empty for an accepted capture", out.screenshotDropped)
	}
}

func TestNormalizeAcceptsPngAndJpegCaptures(t *testing.T) {
	for mime, raw := range map[string][]byte{
		"image/png":  pngBytes(512),
		"image/jpeg": jpegBytes(512),
	} {
		out, err := normalize(SubmitInput{Kind: "bug", Message: "look", Screenshot: shot(mime, raw)})
		if err != nil {
			t.Fatalf("normalize(%s): %v", mime, err)
		}
		if out.screenshot == nil || out.screenshot.Mime != mime {
			t.Fatalf("%s capture dropped (reason=%q)", mime, out.screenshotDropped)
		}
	}
}

func TestNormalizeDropsOversizeCapture(t *testing.T) {
	out, err := normalize(SubmitInput{
		Kind: "bug", Message: "Huge screenshot attached.",
		Screenshot: shot("image/webp", webpBytes(maxScreenshotBytes+1)),
	})
	if err != nil {
		t.Fatalf("normalize must not fail the submission: %v", err)
	}
	if out.screenshot != nil {
		t.Fatal("a capture over the 3 MB cap was stored")
	}
	if out.screenshotDropped != "size" {
		t.Fatalf("drop reason=%q want size", out.screenshotDropped)
	}
}

func TestNormalizeDropsCaptureWhoseMimeLies(t *testing.T) {
	// PNG bytes announced as WebP. Accepting the declared type would let a
	// reporter choose the Content-Type we later serve back to an operator.
	out, err := normalize(SubmitInput{
		Kind: "bug", Message: "Mislabelled capture.",
		Screenshot: shot("image/webp", pngBytes(512)),
	})
	if err != nil {
		t.Fatalf("normalize must not fail the submission: %v", err)
	}
	if out.screenshot != nil {
		t.Fatalf("stored a capture whose bytes are not %s", out.screenshot.Mime)
	}
	if out.screenshotDropped != "content" {
		t.Fatalf("drop reason=%q want content", out.screenshotDropped)
	}
}

func TestNormalizeDropsNonImagePayload(t *testing.T) {
	out, _ := normalize(SubmitInput{
		Kind: "bug", Message: "Not an image at all.",
		Screenshot: shot("image/png", []byte("<html><body>not a picture</body></html>")),
	})
	if out.screenshot != nil {
		t.Fatal("stored a payload that is not an image")
	}
}

func TestNormalizeDropsCaptureWithBadMetadata(t *testing.T) {
	cases := map[string]*ScreenshotInput{
		"mime": {Data: base64.StdEncoding.EncodeToString(webpBytes(64)),
			Mime: "image/svg+xml", Width: 100, Height: 100},
		"dimensions": {Data: base64.StdEncoding.EncodeToString(webpBytesSized(64, 1, maxScreenshotEdge+1)),
			Mime: "image/webp", Width: 0, Height: 100},
		"encoding": {Data: "!!! not base64 !!!", Mime: "image/webp", Width: 100, Height: 100},
	}
	for want, in := range cases {
		out, err := normalize(SubmitInput{Kind: "bug", Message: "hm", Screenshot: in})
		if err != nil {
			t.Fatalf("%s: normalize must not fail the submission: %v", want, err)
		}
		if out.screenshot != nil {
			t.Fatalf("%s: capture was stored", want)
		}
		if out.screenshotDropped != want {
			t.Fatalf("drop reason=%q want %q", out.screenshotDropped, want)
		}
	}
}

func TestNormalizeToleratesADataURLPrefix(t *testing.T) {
	raw := webpBytes(64)
	out, _ := normalize(SubmitInput{Kind: "bug", Message: "hm", Screenshot: &ScreenshotInput{
		Data:   "data:image/webp;base64," + base64.StdEncoding.EncodeToString(raw),
		Mime:   "image/webp",
		Width:  10,
		Height: 10,
	}})
	if out.screenshot == nil || !bytes.Equal(out.screenshot.Data, raw) {
		t.Fatalf("a stray data: header lost the capture (reason=%q)", out.screenshotDropped)
	}
}

// The bomb the size cap cannot catch: a solid-colour PNG a few hundred KB wide
// on the wire that claims a 20000x20000 canvas. The triage console puts whatever
// we store into an <img>, so storing it hands an operator a ~1.6 GB decode.
func TestNormalizeDropsADecompressionBomb(t *testing.T) {
	out, err := normalize(SubmitInput{
		Kind: "bug", Message: "look at this",
		Screenshot: &ScreenshotInput{
			Data: base64.StdEncoding.EncodeToString(pngBytesSized(4096, 20000, 20000)),
			Mime: "image/png",
			// Declared honestly — the point is that the payload itself is the bomb.
			Width:  20000,
			Height: 20000,
		},
	})
	if err != nil {
		t.Fatalf("a bomb must drop the picture, not fail the report: %v", err)
	}
	if out.screenshot != nil {
		t.Fatal("a 400-megapixel capture was stored")
	}
	if out.screenshotDropped != "pixels" {
		t.Fatalf("drop reason=%q want \"pixels\"", out.screenshotDropped)
	}
	if out.Message != "look at this" {
		t.Fatalf("the report text was lost with the picture: %q", out.Message)
	}
}

// The stored size is what the admin console labels the capture with, so it has
// to come from the bytes rather than from two integers anybody can type.
func TestNormalizeTakesTheSizeFromTheHeaderNotTheClaim(t *testing.T) {
	for _, tc := range []struct {
		mime string
		raw  []byte
	}{
		{"image/webp", webpBytesSized(256, 1280, 720)},
		{"image/png", pngBytesSized(256, 1280, 720)},
		{"image/jpeg", jpegBytesSized(256, 1280, 720)},
	} {
		t.Run(tc.mime, func(t *testing.T) {
			out, err := normalize(SubmitInput{
				Kind: "bug", Message: "hm",
				Screenshot: &ScreenshotInput{
					Data:   base64.StdEncoding.EncodeToString(tc.raw),
					Mime:   tc.mime,
					Width:  7, // a lie
					Height: 7,
				},
			})
			if err != nil {
				t.Fatalf("normalize: %v", err)
			}
			if out.screenshot == nil {
				t.Fatalf("capture dropped (reason=%q)", out.screenshotDropped)
			}
			if out.screenshot.Width != 1280 || out.screenshot.Height != 720 {
				t.Fatalf("size=%dx%d want 1280x720 read from the header",
					out.screenshot.Width, out.screenshot.Height)
			}
		})
	}
}

// A payload with the right magic bytes but no readable header is not a picture.
func TestNormalizeDropsAnUnreadableHeader(t *testing.T) {
	truncated := pngBytesSized(24, 800, 600)[:20]
	out, _ := normalize(SubmitInput{
		Kind: "bug", Message: "hm",
		Screenshot: &ScreenshotInput{
			Data:   base64.StdEncoding.EncodeToString(truncated),
			Mime:   "image/png",
			Width:  800,
			Height: 600,
		},
	})
	if out.screenshot != nil {
		t.Fatal("a truncated header was stored as a capture")
	}
	if out.screenshotDropped != "header" {
		t.Fatalf("drop reason=%q want \"header\"", out.screenshotDropped)
	}
}

func TestNormalizeAcceptsNoScreenshot(t *testing.T) {
	out, err := normalize(SubmitInput{Kind: "bug", Message: "No picture."})
	if err != nil {
		t.Fatalf("normalize: %v", err)
	}
	if out.screenshot != nil || out.screenshotDropped != "" {
		t.Fatalf("absent screenshot produced blob=%v reason=%q", out.screenshot, out.screenshotDropped)
	}
}

// --- submission ---

func TestSubmitStoresDecodedCaptureBytes(t *testing.T) {
	store := &stubStore{}
	h := NewHandler(store, stubAuth{}, &capturingNotifier{})
	raw := webpBytes(1024)

	rr := serve(t, h, postFeedback(t, SubmitInput{
		Kind: "bug", Message: "Sidebar clips the header.",
		Screenshot: shot("image/webp", raw),
	}))
	if rr.Code != http.StatusCreated {
		t.Fatalf("status=%d want 201 body=%s", rr.Code, rr.Body.String())
	}
	if store.created.screenshot == nil {
		t.Fatal("the capture never reached the store")
	}
	if !bytes.Equal(store.created.screenshot.Data, raw) {
		t.Fatal("the store received something other than the decoded bytes")
	}
}

// The attachment has its own, much tighter budget than the text: POST
// /api/feedback is unauthenticated, and the transport limiter cannot tell a
// 2 KB report from a 3 MB one because it runs before the body is read.
func TestSubmitRationsCapturesPerClient(t *testing.T) {
	store := &stubStore{}
	h := NewHandler(store, stubAuth{}, &capturingNotifier{})
	h.captures = newCaptureBudget(1, time.Hour)

	send := func() *stubStore {
		store.created = normalizedSubmission{}
		rr := serve(t, h, postFeedback(t, SubmitInput{
			Kind: "bug", Message: "Sidebar clips the header.",
			Screenshot: shot("image/webp", webpBytes(1024)),
		}))
		if rr.Code != http.StatusCreated {
			t.Fatalf("status=%d want 201 body=%s", rr.Code, rr.Body.String())
		}
		return store
	}

	if send().created.screenshot == nil {
		t.Fatal("the first capture inside the budget was dropped")
	}
	second := send().created
	if second.screenshot != nil {
		t.Fatal("a second capture was stored despite a budget of one")
	}
	if second.screenshotDropped != "rate" {
		t.Fatalf("drop reason=%q want \"rate\"", second.screenshotDropped)
	}
	// Rationing pictures must never cost somebody their words.
	if second.Message != "Sidebar clips the header." {
		t.Fatalf("the report text was lost with the picture: %q", second.Message)
	}
}

// A bad attachment must cost the reporter their picture, not their report.
func TestSubmitKeepsTheReportWhenTheCaptureIsDropped(t *testing.T) {
	store := &stubStore{}
	h := NewHandler(store, stubAuth{}, &capturingNotifier{})

	rr := serve(t, h, postFeedback(t, SubmitInput{
		Kind: "bug", Message: "Running the snippet spins forever.",
		Screenshot: shot("image/webp", pngBytes(512)), // lying mime
	}))
	if rr.Code != http.StatusCreated {
		t.Fatalf("status=%d want 201 — a bad attachment must not lose the report", rr.Code)
	}
	if store.created.Message != "Running the snippet spins forever." {
		t.Fatalf("message=%q was not saved", store.created.Message)
	}
	if store.created.screenshot != nil {
		t.Fatal("the rejected capture was stored anyway")
	}
	if store.created.screenshotDropped == "" {
		t.Fatal("the drop was not recorded for telemetry")
	}
}

// --- serving ---

const shotOwner = "44444444-4444-4444-4444-444444444444"

func storedShot(mime string, data []byte, ownerID string) *stubStore {
	item := Item{
		ID: "11111111-1111-1111-1111-111111111111", Reference: "FB-ABC234",
		Message: "Broken", Status: "new", HasScreenshot: true,
	}
	if ownerID != "" {
		owner := ownerID
		item.ProfileID = &owner
	}
	return &stubStore{item: item, shotMime: mime, shotData: data}
}

func TestAdminScreenshotServesTheBytes(t *testing.T) {
	raw := webpBytes(300)
	h := adminHandler(storedShot("image/webp", raw, shotOwner), "support")

	rr := serve(t, h, httptest.NewRequest(http.MethodGet,
		"/api/admin/feedback/11111111-1111-1111-1111-111111111111/screenshot", nil))
	if rr.Code != http.StatusOK {
		t.Fatalf("status=%d want 200 body=%s", rr.Code, rr.Body.String())
	}
	if !bytes.Equal(rr.Body.Bytes(), raw) {
		t.Fatalf("body is %d bytes, want the stored %d", rr.Body.Len(), len(raw))
	}
	head := rr.Header()
	if got := head.Get("Content-Type"); got != "image/webp" {
		t.Fatalf("Content-Type=%q want image/webp", got)
	}
	if got := head.Get("Content-Length"); got != strconv.Itoa(len(raw)) {
		t.Fatalf("Content-Length=%q want %d", got, len(raw))
	}
	// Not merely `private`: that still permits the operator's browser to write a
	// picture of a customer's screen to disk.
	if got := head.Get("Cache-Control"); got != "no-store" {
		t.Fatalf("Cache-Control=%q want no-store", got)
	}
	if got := head.Get("X-Content-Type-Options"); got != "nosniff" {
		t.Fatalf("X-Content-Type-Options=%q want nosniff", got)
	}
	if got := head.Get("Content-Disposition"); got != `inline; filename="FB-ABC234.webp"` {
		t.Fatalf("Content-Disposition=%q", got)
	}
}

func TestAdminScreenshotRejectsNonAdmins(t *testing.T) {
	h := adminHandler(storedShot("image/webp", webpBytes(64), shotOwner), "editor")
	rr := serve(t, h, httptest.NewRequest(http.MethodGet,
		"/api/admin/feedback/11111111-1111-1111-1111-111111111111/screenshot", nil))
	if rr.Code != http.StatusForbidden {
		t.Fatalf("status=%d want 403", rr.Code)
	}
}

func TestReporterScreenshotServesTheirOwnCapture(t *testing.T) {
	raw := jpegBytes(128)
	store := storedShot("image/jpeg", raw, shotOwner)
	h := NewHandler(store, stubAuth{p: &identitykit.Profile{ID: shotOwner}}, &capturingNotifier{})

	rr := serve(t, h, httptest.NewRequest(http.MethodGet,
		"/api/feedback/11111111-1111-1111-1111-111111111111/screenshot", nil))
	if rr.Code != http.StatusOK {
		t.Fatalf("status=%d want 200 body=%s", rr.Code, rr.Body.String())
	}
	if !bytes.Equal(rr.Body.Bytes(), raw) {
		t.Fatal("reporter did not receive their own capture")
	}
	if got := rr.Header().Get("Content-Disposition"); !strings.HasSuffix(got, `.jpg"`) {
		t.Fatalf("Content-Disposition=%q want a .jpg filename", got)
	}
}

// Someone else's report is 404, never 403: a 403 would confirm the id exists.
func TestReporterScreenshotHidesSomeoneElsesReport(t *testing.T) {
	store := storedShot("image/webp", webpBytes(256), shotOwner)
	h := NewHandler(store, stubAuth{p: &identitykit.Profile{ID: "99999999-9999-9999-9999-999999999999"}}, &capturingNotifier{})

	rr := serve(t, h, httptest.NewRequest(http.MethodGet,
		"/api/feedback/11111111-1111-1111-1111-111111111111/screenshot", nil))
	if rr.Code != http.StatusNotFound {
		t.Fatalf("status=%d want 404 for another reporter's capture", rr.Code)
	}
	if bytes.Contains(rr.Body.Bytes(), []byte("RIFF")) {
		t.Fatal("the response leaked the capture it refused to serve")
	}
}

func TestReporterScreenshotHidesAnonymousReports(t *testing.T) {
	// An anonymous report has no owner, so no signed-in reporter owns it.
	store := storedShot("image/webp", webpBytes(256), "")
	h := NewHandler(store, stubAuth{p: &identitykit.Profile{ID: shotOwner}}, &capturingNotifier{})

	rr := serve(t, h, httptest.NewRequest(http.MethodGet,
		"/api/feedback/11111111-1111-1111-1111-111111111111/screenshot", nil))
	if rr.Code != http.StatusNotFound {
		t.Fatalf("status=%d want 404 for an unowned report", rr.Code)
	}
}

func TestReporterScreenshotRequiresASession(t *testing.T) {
	h := NewHandler(storedShot("image/webp", webpBytes(64), shotOwner), stubAuth{}, &capturingNotifier{})
	rr := serve(t, h, httptest.NewRequest(http.MethodGet,
		"/api/feedback/11111111-1111-1111-1111-111111111111/screenshot", nil))
	if rr.Code != http.StatusUnauthorized {
		t.Fatalf("status=%d want 401", rr.Code)
	}
}

func TestScreenshotIsNotFoundWhenNoCaptureIsStored(t *testing.T) {
	h := adminHandler(storedShot("", nil, shotOwner), "owner")
	rr := serve(t, h, httptest.NewRequest(http.MethodGet,
		"/api/admin/feedback/11111111-1111-1111-1111-111111111111/screenshot", nil))
	if rr.Code != http.StatusNotFound {
		t.Fatalf("status=%d want 404 for a report with no capture", rr.Code)
	}
}

func TestPublicViewCarriesTheScreenshotFlag(t *testing.T) {
	got := Item{HasScreenshot: true, ClientIP: "203.0.113.9"}.publicView()
	if !got.HasScreenshot {
		t.Fatal("a reporter cannot tell their own capture is attached")
	}
	if got.ClientIP != "" {
		t.Fatal("publicView leaked an operator-only field")
	}
}

func TestScreenshotFilenameScrubsTheReference(t *testing.T) {
	got := screenshotFilename("FB-\"evil\r\nX-Injected: 1", "image/png")
	if strings.ContainsAny(got, "\"\r\n ") {
		t.Fatalf("filename=%q still carries header-injection characters", got)
	}
	if !strings.HasSuffix(got, ".png") {
		t.Fatalf("filename=%q want a .png extension", got)
	}
}
