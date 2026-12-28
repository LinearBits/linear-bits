// Command mailpreview renders every catalog template and message sample to a
// directory: one .html and one .txt per sample, plus an index.html gallery
// that frames each sample at desktop and phone widths, light and dark.
//
// It renders catalog sample data only — the same data the admin console
// previews — so it needs no database, no secrets and no mail provider.
//
//	go run ./cmd/mailpreview -out /tmp/mail-preview
//	go run ./cmd/mailpreview -out /tmp/mail-preview -assets http://localhost:5173
package main

import (
	"flag"
	"fmt"
	"html"
	"os"
	"path/filepath"
	"strings"

	"github.com/LinearBits/linear-bits/shared/mail"
)

func main() {
	out := flag.String("out", "mail-preview", "directory to write the preview into")
	assets := flag.String("assets", "", "origin serving /assets/email/ (defaults to shared/mail asset base); http://localhost:PORT for a local preview")
	art := flag.String("art", "", "copy this assets/email directory into -out, to serve the preview and its art from one local origin")
	postal := flag.String("postal", "", "postal address to print in footers")
	site := flag.String("site", "", "app origin the links point at (defaults to shared/mail site base), e.g. https://learn.example.test")
	flag.Parse()

	if *assets != "" && !mail.SetAssetBaseURL(*assets) {
		fail(fmt.Errorf("-assets must be an https origin or http://localhost:PORT"))
	}
	if *site != "" && !mail.SetSiteBaseURL(*site) {
		fail(fmt.Errorf("-site must be an https origin or http://localhost:PORT"))
	}
	if *postal != "" {
		mail.SetPostalAddress(*postal)
	}
	if err := os.MkdirAll(*out, 0o755); err != nil {
		fail(err)
	}
	if *art != "" {
		if err := copyArt(*out, *art); err != nil {
			fail(err)
		}
	}

	type entry struct{ kind, id, name, subject string }
	var entries []entry
	for _, t := range mail.Templates() {
		entries = append(entries, entry{"template", t.ID, t.Name, ""})
	}
	for _, m := range mail.Messages() {
		entries = append(entries, entry{"message", m.ID, m.Name, m.Subject})
	}

	var cards strings.Builder
	for _, e := range entries {
		var page string
		var err error
		if e.kind == "template" {
			page, err = mail.RenderTemplateSample(e.id)
		} else {
			page, err = mail.RenderMessageSample(e.id)
		}
		if err != nil {
			fail(fmt.Errorf("%s %s: %w", e.kind, e.id, err))
		}
		base := e.kind + "-" + e.id
		write(filepath.Join(*out, base+".html"), page)
		write(filepath.Join(*out, base+".txt"), mail.TextFromHTML(page))
		fmt.Fprintf(&cards, `<section><h2>%s <small>%s · %s · %d KB</small></h2><p>%s</p>
<div class="row"><iframe src="%s.html" width="660" height="900" loading="lazy"></iframe><iframe src="%s.html" width="375" height="900" loading="lazy"></iframe><pre>%s</pre></div></section>`,
			html.EscapeString(e.name), e.kind, html.EscapeString(e.id), len(page)/1024,
			html.EscapeString(e.subject), base, base, html.EscapeString(mail.TextFromHTML(page)))
	}

	write(filepath.Join(*out, "index.html"), `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>LinearBits mail preview</title>
<style>body{margin:0;padding:24px;font:14px system-ui,sans-serif;background:#f6f8f8;color:#0a1f1c}
section{margin:0 0 40px}h2{font-size:18px;margin:0 0 4px}small{color:#536d68;font-weight:400}
.row{display:flex;gap:16px;align-items:flex-start;overflow-x:auto}iframe{border:1px solid #d9e5e2;border-radius:12px;background:#fff;flex:none}
pre{flex:1;min-width:280px;max-height:900px;overflow:auto;white-space:pre-wrap;background:#fff;border:1px solid #d9e5e2;border-radius:12px;padding:12px;font-size:12px}
@media (prefers-color-scheme:dark){body{background:#061615;color:#e5fff9}pre,iframe{background:#0b2522;border-color:#1f4a44;color:#e5fff9}}</style>
</head><body><h1>LinearBits mail preview</h1><p>`+fmt.Sprint(len(entries))+` samples. Each page is shown at 660 px and 375 px, with its plain-text part. Toggle the OS theme to check dark mode.</p>`+cards.String()+`</body></html>`)
	fmt.Printf("wrote %d samples to %s\n", len(entries), *out)
}

// copyArt replaces <out>/assets/email with a copy of art. It refuses when the
// two directories overlap: clearing the destination first would delete the
// source it is about to copy from.
func copyArt(out, art string) error {
	root, err := resolvePath(out)
	if err != nil {
		return err
	}
	dest := filepath.Join(root, "assets", "email")
	src, err := resolvePath(art)
	if err != nil {
		return err
	}
	if pathWithin(dest, src) || pathWithin(src, dest) {
		return fmt.Errorf("-art %s overlaps the preview's own %s; pass art from outside -out", art, dest)
	}
	if err := os.RemoveAll(dest); err != nil {
		return err
	}
	if err := os.CopyFS(dest, os.DirFS(src)); err != nil {
		return fmt.Errorf("copy art: %w", err)
	}
	return nil
}

// resolvePath is path made absolute with its symlinks followed, so two
// spellings of one directory compare equal.
func resolvePath(path string) (string, error) {
	abs, err := filepath.Abs(path)
	if err != nil {
		return "", err
	}
	return filepath.EvalSymlinks(abs)
}

// pathWithin reports whether path is dir or lies under it.
func pathWithin(dir, path string) bool {
	rel, err := filepath.Rel(dir, path)
	return err == nil && rel != ".." && !strings.HasPrefix(rel, ".."+string(filepath.Separator))
}

func write(path, body string) {
	//nolint:gosec // G306: local HTML preview artifact intended to be readable by browsers.
	if err := os.WriteFile(path, []byte(body), 0o644); err != nil {
		fail(err)
	}
}

func fail(err error) {
	fmt.Fprintln(os.Stderr, "mailpreview:", err)
	os.Exit(1)
}
