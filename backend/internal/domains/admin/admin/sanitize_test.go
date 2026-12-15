package admin

import (
	"regexp"
	"strings"
	"testing"
)

var hrefAttr = regexp.MustCompile(`(?i)href\s*=`)

// layeredScript splices a <script> back together once the one inside it is
// gone, so a single strip removes exactly one layer and the markup stays linear
// in its depth.
func layeredScript(depth int) string {
	return strings.Repeat("<scr", depth) + "<script>x</script>" + strings.Repeat("ipt>", depth)
}

// An inline <style> is document-global once the glyph is rendered: it restyles
// the whole page and @import makes every viewer's browser fetch the URL.
func TestSanitizeSVGStripsStyleElements(t *testing.T) {
	for name, tc := range map[string]struct {
		in  string
		bad []string
	}{
		"paired": {
			`<style>@import url(https://evil.test/x.css);body{display:none}</style><path d="M0 0"/>`,
			[]string{"<style", "</style", "@import", "evil.test", "display:none"},
		},
		"attributes": {
			`<STYLE type="text/css">body{display:none}</STYLE ><path d="M0 0"/>`,
			[]string{"<style", "</style", "display:none"},
		},
		// With no closing tag the extent of the stylesheet is unknown, so only the
		// tag can go.
		"unclosed":   {`<path d="M0 0"/><style>@import url(https://evil.test/x.css);`, []string{"<style"}},
		"lone close": {`<path d="M0 0"/></style>`, []string{"</style"}},
	} {
		out := strings.ToLower(sanitizeSVG(tc.in))
		for _, bad := range tc.bad {
			if strings.Contains(out, bad) {
				t.Errorf("%s: %q survived: %q", name, bad, out)
			}
		}
		if !strings.Contains(out, "<path") {
			t.Errorf("%s: benign markup dropped: %q", name, out)
		}
	}
}

// Removing an on* handler used to run after the tag rules, so a tag split around
// one was assembled into <style>, <script> or <foreignObject> after they had run.
func TestSanitizeSVGDoesNotReassembleTagsAroundAHandler(t *testing.T) {
	for name, tc := range map[string]struct{ in, bad string }{
		"style":         {`<sty onx="a"le>@import url(https://evil.test/x.css);</sty onx="a"le><path d="M0 0"/>`, "<style"},
		"script":        {`<scr onx="a"ipt>alert(1)</scr onx="a"ipt><path d="M0 0"/>`, "<script"},
		"foreignObject": {`<foreign onx="a"Object><body>hi</body></foreign onx="a"Object>`, "<foreignobject"},
	} {
		out := strings.ToLower(sanitizeSVG(tc.in))
		if strings.Contains(out, tc.bad) || strings.Contains(out, "evil.test") || strings.Contains(out, "alert(1)") {
			t.Errorf("%s reassembled: %q", name, out)
		}
	}
}

func TestSanitizeSVGStripsAHandlerThatFollowsAClosingQuote(t *testing.T) {
	for _, in := range []string{
		`<circle r="5"onload="steal()"/>`,
		`<circle r='5'onload='steal()'/>`,
		`<circle r="5"/onload="steal()"/>`,
	} {
		out := strings.ToLower(sanitizeSVG(in))
		if strings.Contains(out, "onload") || strings.Contains(out, "steal") {
			t.Errorf("handler survived in %q -> %q", in, out)
		}
		if !strings.Contains(out, "<circle") || !strings.Contains(out, "r=") {
			t.Errorf("circle was mangled: %q -> %q", in, out)
		}
	}
	// The quote closes the previous value; taking it with the handler would
	// leave that attribute open and swallow what follows.
	if got := sanitizeSVG(`<circle r="5"onload="x()" cx="1"/>`); !strings.Contains(got, `r="5"`) || !strings.Contains(got, `cx="1"`) {
		t.Errorf("neighbouring attributes damaged: %q", got)
	}
}

// A glyph only ever references itself. <image> and <feImage> fetch a remote href
// (an IP and referrer beacon) and <a> navigates to it.
func TestSanitizeSVGDropsReferencesThatLeaveTheDocument(t *testing.T) {
	for _, in := range []string{
		`<image href="https://evil.test/t.png" width="5" height="5"/>`,
		`<image xlink:href="https://evil.test/t.png" width="5" height="5"/>`,
		`<image href="//evil.test/t.png"/>`,
		`<image href=https://evil.test/t.png />`,
		`<image href="  https://evil.test/t.png"/>`,
		`<image href="&#104;ttps://evil.test/t.png"/>`,
		`<image href="&#x68;ttps://evil.test/t.png"/>`,
		`<IMAGE HREF="https://evil.test/t.png"/>`,
		`<image href='https://evil.test/t.png'/>`,
		`<filter id="f"><feImage href="https://evil.test/t.png"/></filter>`,
		`<filter id="f"><feImage xlink:href="https://evil.test/t.png"/></filter>`,
		`<a href="https://evil.test/login"><text>x</text></a>`,
		`<a xlink:href="https://evil.test/login"><text>x</text></a>`,
		`<use href="https://evil.test/x.svg#a"/>`,
		`<a href="&#106;avascript:evil.test(1)">x</a>`,
		"<a href=\"java&#9;script:evil.test(1)\">x</a>",
	} {
		out := strings.ToLower(sanitizeSVG(in))
		if strings.Contains(out, "evil.test") {
			t.Errorf("reference survived in %q -> %q", in, out)
		}
		if hrefAttr.MatchString(out) {
			t.Errorf("href attribute survived in %q -> %q", in, out)
		}
	}
}

func TestSanitizeSVGKeepsTheElementWhenItOnlyLosesItsReference(t *testing.T) {
	got := sanitizeSVG(`<image href="https://evil.test/t.png" width="5"/>`)
	if !strings.Contains(got, "<image") || !strings.Contains(got, `width="5"`) {
		t.Errorf("image was mangled: %q", got)
	}
	got = sanitizeSVG(`<a href="https://evil.test"><text>x</text></a>`)
	if !strings.Contains(got, "<text>x</text>") {
		t.Errorf("link content was mangled: %q", got)
	}
}

func TestSanitizeSVGKeepsSameDocumentReferences(t *testing.T) {
	for _, in := range []string{
		`<a href="#top"><text>x</text></a>`,
		`<use href="#glyph-a"/>`,
		`<use xlink:href="#glyph-a"/>`,
		`<use href='#glyph-a'/>`,
		`<use href=#glyph-a />`,
		`<use href="&#35;glyph-a"/>`,
	} {
		if out := sanitizeSVG(in); out != in {
			t.Errorf("same-document reference changed: %q -> %q", in, out)
		}
	}
}

// What sanitizeSVG returns must be a fixed point: stripping it again may not
// find anything new, which is what a single pass could not promise.
func TestSanitizeSVGResultIsStable(t *testing.T) {
	for _, in := range []string{
		`<sty onx="a"le>body{}</sty onx="a"le><path d="M0 0"/>`,
		`<scr onx="a"ipt>alert(1)</scr onx="a"ipt>`,
		`<image href="https://evil.test/t.png"/>`,
		layeredScript(2),
	} {
		once := sanitizeSVG(in)
		if twice := sanitizeSVG(once); twice != once {
			t.Errorf("not stable for %q: %q then %q", in, once, twice)
		}
	}
}

func TestSanitizeSVGRefusesMarkupItCannotSettle(t *testing.T) {
	if got := sanitizeSVG(layeredScript(40)); got != "" {
		t.Fatalf("unsettled markup was returned half-stripped: %.80q", got)
	}
	if got := sanitizeSVG(layeredScript(2)); strings.Contains(strings.ToLower(got), "<script") {
		t.Fatalf("script survived: %q", got)
	}
}

// A realistic glyph must come out byte for byte: strokes and fills, a group with
// a transform, a gradient referenced by fragment, a same-document <use>, and
// attribute values that merely begin with the letters "on".
func TestSanitizeSVGKeepsAnHonestGlyphByteForByte(t *testing.T) {
	in := `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">` +
		`<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4f46e5"/><stop offset="1" stop-color="#06b6d4"/></linearGradient></defs>` +
		`<circle cx="12" cy="12" r="9" fill="url(#g)" opacity="0.15"/>` +
		`<path d="M12 7v5l3 2"/>` +
		`<g transform="translate(1 1) scale(0.9)" class="onboarding"><rect x="3" y="3" width="4" height="4" rx="1" fill="#ffffff" opacity="0.5"/></g>` +
		`<use href="#g" xlink:href="#g"/>` +
		`<text x="12" y="22" font-size="3" text-anchor="middle">on/off</text>` +
		`</svg>`
	if got := sanitizeSVG(in); got != in {
		t.Fatalf("honest glyph changed:\n in: %s\nout: %s", in, got)
	}
}
