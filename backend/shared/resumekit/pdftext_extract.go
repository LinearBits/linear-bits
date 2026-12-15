package resumekit

import (
	"bytes"
	"fmt"
	"regexp"
	"sort"
	"strings"
	"unicode"
	"unicode/utf8"
)

func (f *pdfFile) pages() []pdfDict {
	var catalog pdfDict
	nums := make([]int, 0, len(f.objects))
	for num := range f.objects {
		nums = append(nums, num)
	}
	sort.Ints(nums)
	for _, num := range nums {
		if d, ok := f.objects[num].value.(pdfDict); ok && d.name("Type") == "Catalog" {
			catalog = d
		}
	}
	if catalog == nil {
		return nil
	}
	var out []pdfDict
	visited := map[int]bool{}
	var walk func(node any, inherited, inheritedBox any, depth int)
	walk = func(node any, inherited, inheritedBox any, depth int) {
		if depth > 64 || len(out) >= maxPDFPages {
			return
		}
		if ref, ok := node.(pdfRef); ok {
			if visited[ref.num] {
				return
			}
			visited[ref.num] = true
		}
		dict := f.dict(node)
		if dict == nil {
			return
		}
		res := dict["Resources"]
		if res == nil {
			res = inherited
		}
		box := dict["MediaBox"]
		if box == nil {
			box = inheritedBox
		}
		if kids, ok := f.resolve(dict["Kids"]).(pdfArray); ok && dict.name("Type") != "Page" {
			for _, kid := range kids {
				walk(kid, res, box, depth+1)
			}
			return
		}
		page := pdfDict{"Contents": dict["Contents"], "Resources": res, "MediaBox": box}
		out = append(out, page)
	}
	walk(catalog["Pages"], nil, nil, 0)
	return out
}

func (f *pdfFile) contentStreams(v any) [][]byte {
	var refs []any
	switch c := v.(type) {
	case pdfRef:
		if arr, ok := f.resolve(c).(pdfArray); ok {
			refs = append(refs, arr...)
		} else {
			refs = append(refs, c)
		}
	case pdfArray:
		refs = append(refs, c...)
	}
	var out [][]byte
	for _, ref := range refs {
		if obj, _ := f.streamOf(ref); obj != nil {
			if data := f.decode(obj); data != nil {
				out = append(out, data)
			}
		}
	}
	return out
}

var pdfTextOperatorRe = regexp.MustCompile(`\bBT\b[\s\S]*?\b(?:Tj|TJ)\b`)

// skippedStream reports streams that never hold page text: fonts, images,
// metadata, color profiles, cross-reference and object streams.
func skippedStream(dict pdfDict) bool {
	if dict == nil {
		return false
	}
	for _, key := range []string{"FontFile", "FontFile2", "FontFile3", "Length1", "Length2", "Length3", "N", "FunctionType", "ShadingType", "PatternType"} {
		if _, ok := dict[key]; ok {
			return true
		}
	}
	switch dict.name("Type") {
	case "XRef", "ObjStm", "Metadata", "EmbeddedFile", "XObject":
		if dict.name("Subtype") != "Form" {
			return true
		}
	}
	switch dict.name("Subtype") {
	case "Image", "XML", "Type1C", "CIDFontType0C", "OpenType":
		return true
	}
	return false
}

// extractPDFText reads page text from a PDF without external dependencies.
func extractPDFText(data []byte) (string, error) {
	if !bytes.HasPrefix(bytes.TrimSpace(data), []byte("%PDF-")) {
		return "", fmt.Errorf("file content does not match PDF signature")
	}
	if bytes.Contains(data, []byte("/Encrypt")) {
		return "", ErrEncryptedDocument
	}
	f := parsePDFFile(data)
	w := &pdfTextWriter{}
	pages := f.pages()
	streams := 0
	for _, page := range pages {
		res := f.resources(page["Resources"])
		if !w.full() {
			if body := pageContent(f.contentStreams(page["Contents"]), &streams); len(body) > 0 {
				f.runContent(body, res, w, pdfIdentity, 0, map[int]bool{}, nil)
			}
		}
		w.pageBreak()
	}
	if len(pages) == 0 {
		// No usable page tree: read every text-bearing content stream in object
		// order, with the fonts any resource dictionary names.
		fonts := pdfDict{}
		nums := make([]int, 0, len(f.objects))
		for num := range f.objects {
			nums = append(nums, num)
		}
		sort.Ints(nums)
		for _, num := range nums {
			if d, ok := f.objects[num].value.(pdfDict); ok {
				for name, font := range f.dict(d["Font"]) {
					if _, exists := fonts[name]; !exists {
						fonts[name] = font
					}
				}
			}
		}
		for _, num := range nums {
			obj := f.objects[num]
			dict, _ := obj.value.(pdfDict)
			if !obj.hasStream || skippedStream(dict) || streams >= maxPDFStreams || w.full() {
				continue
			}
			body := f.decode(obj)
			if body == nil || !pdfTextOperatorRe.Match(body) {
				continue
			}
			streams++
			f.runContent(body, pdfResources{fonts: fonts}, w, pdfIdentity, maxPDFFormDepth, nil, nil)
			w.pageBreak()
		}
	}
	text := cleanExtractedText(w.out.String())
	if text == "" {
		return "", fmt.Errorf("%w in this PDF (it may be a scan or an image)", ErrUnreadableDocument)
	}
	return text, nil
}

func cleanExtractedText(s string) string {
	s = ligatureExpansions.Replace(s)
	s = strings.Map(func(r rune) rune {
		switch {
		case r == '\n' || r == '\t':
			return r
		case r == '\u00a0' || r == '\u2007' || r == '\u202f':
			return ' '
		case r == utf8.RuneError || unicode.IsControl(r) || unicode.Is(unicode.Co, r) || unicode.Is(unicode.Cs, r):
			return -1
		case r == '\u00ad' || r == '\u200b' || r == '\ufeff':
			return -1
		}
		return r
	}, s)
	var lines []string
	for _, line := range strings.Split(s, "\n") {
		if line = strings.Join(strings.Fields(line), " "); line != "" {
			lines = append(lines, line)
		}
	}
	return strings.Join(lines, "\n")
}

// ---- readability -----------------------------------------------------------

var fontTableMarkers = []string{"hhea", "hmtx", "maxp", "loca", "glyf", "cmap", "OS/2", "CIDInit", "begincmap", "endstream"}

// LooksLikeReadableText reports whether extracted text reads as words rather
// than binary noise (font tables, compressed bytes, glyph ids read as text).
func LooksLikeReadableText(s string) bool { return looksLikeReadableText(s) }

func looksLikeReadableText(s string) bool {
	s = strings.TrimSpace(s)
	if s == "" {
		return false
	}
	markers := 0
	for _, m := range fontTableMarkers {
		if strings.Contains(s, m) {
			markers++
		}
	}
	if markers >= 2 {
		return false
	}
	var letters, spaces, odd, total int
	for _, r := range s {
		total++
		switch {
		case unicode.IsLetter(r):
			letters++
		case unicode.IsSpace(r):
			spaces++
		case unicode.IsDigit(r):
		case strings.ContainsRune("^{}$~`\\<>=", r), unicode.IsControl(r), r == utf8.RuneError:
			odd++
		}
	}
	visible := total - spaces
	if visible == 0 {
		return false
	}
	if visible < 12 {
		return letters*2 >= visible
	}
	if letters*100 < visible*55 || odd*100 > visible*6 {
		return false
	}
	fields := strings.Fields(s)
	if len(fields) < 8 {
		return true
	}
	wordish := 0
	for _, field := range fields {
		word := strings.TrimFunc(field, func(r rune) bool { return !unicode.IsLetter(r) && !unicode.IsDigit(r) })
		if word == "" {
			continue
		}
		clean := true
		ascii := true
		vowel := false
		for _, r := range word {
			if !unicode.IsLetter(r) && !unicode.IsDigit(r) && !strings.ContainsRune("'’.-&+#/", r) {
				clean = false
				break
			}
			if r > unicode.MaxASCII {
				ascii = false
			}
			if strings.ContainsRune("aeiouyAEIOUY", r) {
				vowel = true
			}
		}
		if clean && (!ascii || vowel || len(word) <= 4) {
			wordish++
		}
	}
	return wordish*100 >= len(fields)*55
}
