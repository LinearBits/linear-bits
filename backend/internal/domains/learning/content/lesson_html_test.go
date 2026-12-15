package content

import (
	"encoding/json"
	"strings"
	"testing"
)

func lessonHTMLFromBody(t *testing.T, raw json.RawMessage) string {
	t.Helper()
	var payload struct {
		Blocks []struct {
			HTML string `json:"html"`
		} `json:"blocks"`
	}
	if err := json.Unmarshal(raw, &payload); err != nil {
		t.Fatal(err)
	}
	if len(payload.Blocks) == 0 {
		t.Fatal("no html blocks")
	}
	return payload.Blocks[0].HTML
}

func TestSanitizeLessonBodyHTMLStripsScripts(t *testing.T) {
	raw := json.RawMessage(`{"blocks":[{"kind":"html","html":"<p>Hi</p><script>alert(1)</script><a href=\"javascript:evil()\">x</a>"}]}`)
	html := lessonHTMLFromBody(t, sanitizeLessonBodyHTML(raw))
	lower := strings.ToLower(html)
	if strings.Contains(lower, "<script") {
		t.Fatalf("script survived: %s", html)
	}
	if strings.Contains(lower, "javascript:") {
		t.Fatalf("javascript uri survived: %s", html)
	}
	if !strings.Contains(html, "<p>Hi</p>") {
		t.Fatalf("benign html dropped: %s", html)
	}
}

func TestSanitizeLessonBodyHTMLStripsPairedHostTags(t *testing.T) {
	raw := json.RawMessage(`{"blocks":[{"kind":"html","html":"<p>Hi</p><form action='/'><input></form><style>body{}</style>"}]}`)
	html := lessonHTMLFromBody(t, sanitizeLessonBodyHTML(raw))
	lower := strings.ToLower(html)
	if strings.Contains(lower, "<form") || strings.Contains(lower, "<style") {
		t.Fatalf("paired host tag survived: %s", html)
	}
	if !strings.Contains(html, "<p>Hi</p>") {
		t.Fatalf("benign html dropped: %s", html)
	}
}

// lessonBodyWithHTML builds a lesson body the way the admin save path receives
// it, so the markup under test needs no hand-written JSON escaping.
func lessonBodyWithHTML(t *testing.T, html string) json.RawMessage {
	t.Helper()
	raw, err := json.Marshal(map[string]any{"blocks": []any{map[string]any{"kind": "html", "html": html}}})
	if err != nil {
		t.Fatal(err)
	}
	return raw
}

// layeredScript splices a <script> back together once the one inside it is
// gone, so a single strip removes exactly one layer and the markup stays linear
// in its depth.
func layeredScript(depth int) string {
	return strings.Repeat("<scr", depth) + "<script>x</script>" + strings.Repeat("ipt>", depth)
}

// `<sty onx="a"le>` is not a <style> until its handler is removed, which used to
// happen after the tag rules had already run: the stylesheet was stored.
func TestStripLessonHTMLDoesNotReassembleStyle(t *testing.T) {
	in := `<p>x</p><sty onx="a"le>@import url(https://evil.example/x.css);*{display:none}</sty onx="a"le>`
	html := lessonHTMLFromBody(t, sanitizeLessonBodyHTML(lessonBodyWithHTML(t, in)))
	lower := strings.ToLower(html)
	for _, bad := range []string{"<style", "</style", "@import", "evil.example", "display:none"} {
		if strings.Contains(lower, bad) {
			t.Fatalf("%q survived: %s", bad, html)
		}
	}
	if !strings.Contains(html, "<p>x</p>") {
		t.Fatalf("benign html dropped: %s", html)
	}
}

func TestStripLessonHTMLDropsStyleElementsInAnyShape(t *testing.T) {
	for name, in := range map[string]string{
		"paired":     `<p>x</p><style>body{display:none}</style>`,
		"attributes": `<p>x</p><style type="text/css" media="all">body{display:none}</style >`,
		"uppercase":  `<p>x</p><STYLE>body{display:none}</STYLE>`,
		"unclosed":   `<p>x</p><style>body{display:none}`,
	} {
		out := strings.ToLower(stripLessonHTML(in))
		if strings.Contains(out, "<style") {
			t.Errorf("%s: style element survived: %q", name, out)
		}
		if !strings.Contains(out, "<p>x</p>") {
			t.Errorf("%s: benign html dropped: %q", name, out)
		}
	}
}

func TestStripLessonHTMLDoesNotReassembleScriptOrIframe(t *testing.T) {
	script := stripLessonHTML(`<p>x</p><scr onx="a"ipt>alert(1)</scr onx="a"ipt>`)
	if strings.Contains(strings.ToLower(script), "<script") || strings.Contains(script, "alert(1)") {
		t.Fatalf("script reassembled: %s", script)
	}
	frame := stripLessonHTML(`<p>x</p><ifr onx="a"ame src="https://evil.example"></ifr onx="a"ame>`)
	if strings.Contains(strings.ToLower(frame), "<iframe") || strings.Contains(frame, "evil.example") {
		t.Fatalf("iframe reassembled: %s", frame)
	}
}

// What strip returns must be a fixed point: stripping it again may not find
// anything new, which is what a single pass could not promise.
func TestStripLessonHTMLResultIsStable(t *testing.T) {
	for _, in := range []string{
		`<p>x</p><sty onx="a"le>body{}</sty onx="a"le>`,
		`<scr onx="a"ipt>alert(1)</scr onx="a"ipt>`,
		`<ifr onx="a"ame src=x></ifr onx="a"ame>`,
		layeredScript(2),
	} {
		once := stripLessonHTML(in)
		if twice := stripLessonHTML(once); twice != once {
			t.Errorf("not stable for %q: %q then %q", in, once, twice)
		}
	}
}

func TestStripLessonHTMLRefusesMarkupItCannotSettle(t *testing.T) {
	if got := stripLessonHTML(layeredScript(40)); got != "" {
		t.Fatalf("unsettled markup was returned half-stripped: %.80q", got)
	}
	if got := stripLessonHTML(layeredScript(2)); strings.Contains(strings.ToLower(got), "<script") {
		t.Fatalf("script survived: %q", got)
	}
}

// Honest lesson markup must pass through byte for byte: links with query strings
// and entities, mailto, lists, code with escaped angle brackets, a table and an
// image.
func TestStripLessonHTMLKeepsHonestContentByteForByte(t *testing.T) {
	in := `<h2>Two pointers</h2>` +
		`<p>Keep a <strong>left</strong> and a <em>right</em> index, and move whichever one the <code>sum</code> says to move. ` +
		`See <a href="https://example.com/guide?topic=arrays&amp;level=2" target="_blank" rel="noopener noreferrer">the full guide</a> ` +
		`or write to <a href="mailto:help@example.com">support</a>.</p>` +
		`<ul><li>Sorted input: O(n) time, O(1) space.</li><li>Unsorted input: sort first, then O(n log n).</li></ul>` +
		`<pre><code>while (left &lt; right) { /* compare &amp;&amp; advance */ }</code></pre>` +
		`<blockquote>Check the empty array before you start.</blockquote>` +
		`<table><tr><th>Case</th><td>Result</td></tr></table>` +
		`<img src="https://cdn.example.com/diagrams/two-pointers.png" alt="Two pointers moving inward">`
	if got := stripLessonHTML(in); got != in {
		t.Fatalf("honest content changed:\n in: %s\nout: %s", in, got)
	}
}

func TestStripLessonHTMLClosesBrowserParsingGaps(t *testing.T) {
	for name, in := range map[string]string{
		"slash-separated handler": `<p>x</p><img/onerror=alert(1) src=y>`,
		"slash-separated on svg":  `<p>x</p><svg/onload="alert(1)">`,
		"quote-adjacent handler":  `<p>x</p><img src="y"onerror="alert(1)">`,
		"unclosed template":       `<p>x</p><template><img onerror=alert(1)>`,
		"unclosed srcdoc frame":   `<p>x</p><iframe srcdoc="<script>alert(1)</script>">`,
		"entity-encoded scheme":   `<p>x</p><a href="&#106;avascript:alert(1)">go</a>`,
		"tab inside scheme":       `<p>x</p><a href="java&#x09;script:alert(1)">go</a>`,
		"newline inside scheme":   "<p>x</p><a href=\"java\nscript:alert(1)\">go</a>",
		"svg animate href":        `<p>x</p><svg><a><animate attributeName=href values=javascript:alert(1) /><text>x</text></a></svg>`,
		"svg set href":            `<p>x</p><svg><a><set attributeName="href" to="javascript:alert(1)"></set><text>x</text></a></svg>`,
		"svg animateMotion":       `<p>x</p><svg><a><animateMotion attributeName=href values=javascript:alert(1)/></a></svg>`,
	} {
		out := strings.ToLower(stripLessonHTML(in))
		for _, bad := range []string{"onerror", "onload", "<iframe", "<template", "srcdoc", "alert(1)"} {
			if strings.Contains(out, bad) {
				t.Errorf("%s: %q survived: %q", name, bad, out)
			}
		}
		if !strings.Contains(out, "<p>x</p>") {
			t.Errorf("%s: benign html dropped: %q", name, out)
		}
	}
}
