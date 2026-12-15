package resumekit

import (
	"sort"
	"strconv"
	"strings"
	"unicode/utf16"
	"unicode/utf8"
)

// ---- fonts -----------------------------------------------------------------

type pdfCMap struct {
	codes    map[string]string
	spaces   [][2][]byte // codespace ranges
	byteLens []int
}

type pdfFont struct {
	cmap      *pdfCMap
	multiByte bool // Type0: codes are not single bytes
	encoding  *[256]rune
	symbolic  bool
	// Glyph widths in thousandths of an em, by character code (CID for Type0).
	widths       map[uint64]float64
	defaultWidth float64
	// Design facts the layout reader reports; text extraction ignores them.
	baseName string
	flags    int
	weight   float64
}

func utf16BEString(b []byte) string {
	if len(b)%2 == 1 {
		b = append(b, 0)
	}
	units := make([]uint16, len(b)/2)
	for i := range units {
		units[i] = uint16(b[2*i])<<8 | uint16(b[2*i+1])
	}
	return string(utf16.Decode(units))
}

func codeBytes(v uint64, width int) []byte {
	out := make([]byte, width)
	for i := width - 1; i >= 0; i-- {
		out[i] = byte(v)
		v >>= 8
	}
	return out
}

func bytesToUint(b []byte) uint64 {
	var v uint64
	for _, c := range b {
		v = v<<8 | uint64(c)
	}
	return v
}

func parseToUnicodeCMap(data []byte, f *pdfFile) *pdfCMap {
	// A font rebuilt for every Tf (an inline font dictionary) parses again.
	if !f.spend(len(data)) {
		return nil
	}
	cm := &pdfCMap{codes: map[string]string{}}
	lx := &pdfLexer{b: data}
	lens := map[int]bool{}
	add := func(code []byte, text string) {
		if len(cm.codes) >= maxCMapEntries || len(code) == 0 || len(code) > 4 {
			return
		}
		cm.codes[string(code)] = text
		lens[len(code)] = true
	}
	for steps := 0; steps < 2_000_000; steps++ {
		t, ok := lx.next()
		if !ok {
			break
		}
		if t.kind != 'k' {
			continue
		}
		switch t.text {
		case "begincodespacerange":
			for {
				lo, ok := lx.next()
				if !ok || lo.kind != 's' {
					break
				}
				hi, ok := lx.next()
				if !ok || hi.kind != 's' {
					break
				}
				if len(lo.data) == len(hi.data) && len(lo.data) > 0 && len(lo.data) <= 4 {
					cm.spaces = append(cm.spaces, [2][]byte{lo.data, hi.data})
				}
			}
		case "beginbfchar":
			for {
				src, ok := lx.next()
				if !ok || src.kind != 's' {
					break
				}
				dst, ok := lx.next()
				if !ok {
					break
				}
				switch dst.kind {
				case 's':
					add(src.data, utf16BEString(dst.data))
				case '/':
					if r, ok := glyphNameRune(dst.text); ok {
						add(src.data, string(r))
					}
				}
			}
		case "beginbfrange":
			for {
				lo, ok := lx.next()
				if !ok || lo.kind != 's' {
					break
				}
				hi, ok := lx.next()
				if !ok || hi.kind != 's' || len(hi.data) != len(lo.data) || len(lo.data) > 4 {
					break
				}
				start, end := bytesToUint(lo.data), bytesToUint(hi.data)
				if end < start || end-start > 65_535 {
					// Skip the destination of an unusable range and keep reading.
					_, _ = lx.value(0)
					continue
				}
				if !f.spend((int(end-start) + 1) * pdfCodeCost) {
					break
				}
				dst, ok := lx.value(0)
				if !ok {
					break
				}
				switch d := dst.(type) {
				case pdfString:
					base := []byte(d)
					if len(base) == 0 {
						continue
					}
					for code := start; code <= end; code++ {
						out := append([]byte(nil), base...)
						delta := code - start
						// The last code unit increments across the range.
						if len(out) >= 2 {
							v := uint64(out[len(out)-2])<<8 | uint64(out[len(out)-1])
							v += delta
							out[len(out)-2], out[len(out)-1] = byte(v>>8), byte(v)
						} else {
							out[0] += byte(delta)
						}
						add(codeBytes(code, len(lo.data)), utf16BEString(out))
					}
				case pdfArray:
					for i, item := range d {
						if s, ok := item.(pdfString); ok && start+uint64(i) <= end {
							add(codeBytes(start+uint64(i), len(lo.data)), utf16BEString(s))
						}
					}
				}
			}
		}
	}
	for n := range lens {
		cm.byteLens = append(cm.byteLens, n)
	}
	sort.Ints(cm.byteLens)
	if len(cm.codes) == 0 {
		return nil
	}
	return cm
}

// codeLength picks how many bytes the next character code spans.
func (cm *pdfCMap) codeLength(b []byte) int {
	for _, r := range cm.spaces {
		w := len(r[0])
		if w > len(b) {
			continue
		}
		matches := true
		for i := 0; i < w; i++ {
			if b[i] < r[0][i] || b[i] > r[1][i] {
				matches = false
				break
			}
		}
		if matches {
			return w
		}
	}
	for _, w := range cm.byteLens {
		if w <= len(b) {
			if _, ok := cm.codes[string(b[:w])]; ok {
				return w
			}
		}
	}
	if len(cm.byteLens) > 0 {
		return cm.byteLens[len(cm.byteLens)-1]
	}
	return 1
}

func (f *pdfFile) fontFor(v any) *pdfFont {
	if ref, ok := v.(pdfRef); ok {
		if cached, ok := f.fonts[ref.num]; ok {
			return cached
		}
		font := f.buildFont(f.dict(ref))
		f.fonts[ref.num] = font
		return font
	}
	return f.buildFont(f.dict(v))
}

func (f *pdfFile) buildFont(dict pdfDict) *pdfFont {
	if dict == nil {
		return nil
	}
	font := &pdfFont{widths: map[uint64]float64{}, defaultWidth: 500}
	if obj, _ := f.streamOf(dict["ToUnicode"]); obj != nil {
		if data := f.decode(obj); data != nil {
			font.cmap = parseToUnicodeCMap(data, f)
		}
	}
	font.baseName = dict.name("BaseFont")
	baseFont := strings.ToLower(font.baseName)
	if strings.Contains(baseFont, "courier") || strings.Contains(baseFont, "mono") {
		font.defaultWidth = 600
	}
	if dict.name("Subtype") == "Type0" {
		font.multiByte = true
		font.defaultWidth = 1000
		if descendants, ok := f.resolve(dict["DescendantFonts"]).(pdfArray); ok && len(descendants) > 0 {
			cid := f.dict(descendants[0])
			f.readFontDescriptor(font, cid["FontDescriptor"])
			if dw, ok := f.resolve(cid["DW"]).(float64); ok {
				font.defaultWidth = dw
			}
			if w, ok := f.resolve(cid["W"]).(pdfArray); ok {
				for i := 0; i < len(w) && len(font.widths) < maxCMapEntries; {
					first, ok := f.resolve(w[i]).(float64)
					if !ok || i+1 >= len(w) {
						break
					}
					if list, ok := f.resolve(w[i+1]).(pdfArray); ok {
						if first >= 0 && first <= 0xffffffff && f.spend(len(list)) {
							base := uint64(first)
							for k, item := range list {
								if len(font.widths) >= maxCMapEntries {
									break
								}
								if width, ok := f.resolve(item).(float64); ok {
									font.widths[base+uint64(k)] = width
								}
							}
						}
						i += 2
						continue
					}
					if i+2 >= len(w) {
						break
					}
					if last, ok := f.resolve(w[i+1]).(float64); ok && first >= 0 && last >= first && last <= 0xffffffff && last-first < 65_536 && f.spend((int(last-first)+1)*pdfCodeCost) {
						width, _ := f.resolve(w[i+2]).(float64)
						startCID, endCID := uint64(first), uint64(last)
						for c := startCID; c <= endCID && len(font.widths) < maxCMapEntries; c++ {
							font.widths[c] = width
						}
					}
					i += 3
				}
			}
		}
		return font
	}
	if strings.Contains(baseFont, "symbol") || strings.Contains(baseFont, "dingbat") || strings.Contains(baseFont, "wingding") {
		font.symbolic = true
	}
	if first, ok := f.resolve(dict["FirstChar"]).(float64); ok && first >= 0 && first <= 0xffffffff {
		if widths, ok := f.resolve(dict["Widths"]).(pdfArray); ok && f.spend(len(widths)) {
			base := uint64(first)
			for i, item := range widths {
				if width, ok := f.resolve(item).(float64); ok {
					font.widths[base+uint64(i)] = width
				}
			}
		}
	}
	if desc := f.dict(dict["FontDescriptor"]); desc != nil {
		if mw, ok := f.resolve(desc["MissingWidth"]).(float64); ok && mw > 0 {
			font.defaultWidth = mw
		}
	}
	f.readFontDescriptor(font, dict["FontDescriptor"])
	enc := winAnsiTable
	switch e := f.resolve(dict["Encoding"]).(type) {
	case pdfName:
		if e == "MacRomanEncoding" {
			enc = macRomanTable
		}
	case pdfDict:
		if e.name("BaseEncoding") == "MacRomanEncoding" {
			enc = macRomanTable
		}
		if diffs, ok := f.resolve(e["Differences"]).(pdfArray); ok && f.spend(len(diffs)) {
			code := 0
			for _, item := range diffs {
				switch d := item.(type) {
				case float64:
					code = int(d)
				case pdfName:
					if code >= 0 && code < 256 {
						if r, ok := glyphNameRune(string(d)); ok {
							enc[code] = r
						}
					}
					code++
				}
			}
		}
	}
	font.encoding = &enc
	return font
}

// pdfRun is one shown string: its text and how far it advances the pen.
type pdfRun struct {
	text   string
	width  float64 // sum of glyph widths, thousandths of an em
	glyphs int
	spaces int // single-byte code 32, which word spacing applies to
}

func (font *pdfFont) width(code uint64) float64 {
	if font == nil {
		if code == ' ' {
			return 250
		}
		return 500
	}
	if w, ok := font.widths[code]; ok {
		return w
	}
	if !font.multiByte && code == ' ' && font.defaultWidth >= 500 {
		return font.defaultWidth / 2
	}
	return font.defaultWidth
}

func (font *pdfFont) run(b []byte) pdfRun {
	var r pdfRun
	var sb strings.Builder
	emit := func(code []byte, text string) {
		c := bytesToUint(code)
		r.width += font.width(c)
		r.glyphs++
		if len(code) == 1 && code[0] == ' ' {
			r.spaces++
		}
		sb.WriteString(text)
	}
	switch {
	case font == nil:
		for i := range b {
			if ch := winAnsiTable[b[i]]; ch != 0 {
				emit(b[i:i+1], string(ch))
			} else {
				emit(b[i:i+1], "")
			}
		}
	case font.cmap != nil:
		for i := 0; i < len(b); {
			w := font.cmap.codeLength(b[i:])
			if w <= 0 || i+w > len(b) {
				w = len(b) - i
			}
			code := b[i : i+w]
			text, ok := font.cmap.codes[string(code)]
			if !ok && !font.multiByte && w == 1 && font.encoding != nil {
				if ch := font.encoding[code[0]]; ch != 0 {
					text = string(ch)
				}
			}
			emit(code, text)
			i += w
		}
	case font.multiByte:
		// Without a ToUnicode map, CID codes are glyph ids: unreadable, but the
		// pen still moves.
		for i := 0; i+1 < len(b); i += 2 {
			emit(b[i:i+2], "")
		}
	default:
		for i := range b {
			c := b[i]
			text := ""
			switch {
			case font.symbolic && c > ' ':
				text = "•"
			case font.symbolic:
				text = " "
			default:
				if ch := font.encoding[c]; ch != 0 {
					text = string(ch)
				}
			}
			emit(b[i:i+1], text)
		}
	}
	r.text = sb.String()
	return r
}

// ---- encodings -------------------------------------------------------------

var winAnsiTable = func() [256]rune {
	var t [256]rune
	for i := 0x20; i < 0x7f; i++ {
		t[i] = rune(i)
	}
	t['\t'], t['\n'], t['\r'] = ' ', '\n', '\n'
	for i := 0xa0; i <= 0xff; i++ {
		t[i] = rune(i)
	}
	high := map[int]rune{
		0x80: '€', 0x82: '‚', 0x83: 'ƒ', 0x84: '„', 0x85: '…', 0x86: '†', 0x87: '‡', 0x88: 'ˆ',
		0x89: '‰', 0x8a: 'Š', 0x8b: '‹', 0x8c: 'Œ', 0x8e: 'Ž', 0x91: '‘', 0x92: '’', 0x93: '“',
		0x94: '”', 0x95: '•', 0x96: '–', 0x97: '—', 0x98: '˜', 0x99: '™', 0x9a: 'š', 0x9b: '›',
		0x9c: 'œ', 0x9e: 'ž', 0x9f: 'Ÿ', 0xad: '-',
	}
	for k, v := range high {
		t[k] = v
	}
	return t
}()

var macRomanTable = func() [256]rune {
	var t [256]rune
	for i := 0x20; i < 0x7f; i++ {
		t[i] = rune(i)
	}
	t['\t'], t['\n'], t['\r'] = ' ', '\n', '\n'
	high := map[int]rune{
		0x80: 'Ä', 0x81: 'Å', 0x82: 'Ç', 0x83: 'É', 0x84: 'Ñ', 0x85: 'Ö', 0x86: 'Ü', 0x87: 'á',
		0x88: 'à', 0x89: 'â', 0x8a: 'ä', 0x8b: 'ã', 0x8c: 'å', 0x8d: 'ç', 0x8e: 'é', 0x8f: 'è',
		0x90: 'ê', 0x91: 'ë', 0x92: 'í', 0x93: 'ì', 0x94: 'î', 0x95: 'ï', 0x96: 'ñ', 0x97: 'ó',
		0x98: 'ò', 0x99: 'ô', 0x9a: 'ö', 0x9b: 'õ', 0x9c: 'ú', 0x9d: 'ù', 0x9e: 'û', 0x9f: 'ü',
		0xa5: '•', 0xa9: '©', 0xa8: '®', 0xaa: '™', 0xd0: '–', 0xd1: '—', 0xd2: '“', 0xd3: '”',
		0xd4: '‘', 0xd5: '’', 0xc9: '…', 0xca: ' ',
	}
	for k, v := range high {
		t[k] = v
	}
	return t
}()

var glyphNames = map[string]rune{
	"space": ' ', "exclam": '!', "quotedbl": '"', "numbersign": '#', "dollar": '$', "percent": '%',
	"ampersand": '&', "quotesingle": '\'', "parenleft": '(', "parenright": ')', "asterisk": '*',
	"plus": '+', "comma": ',', "hyphen": '-', "period": '.', "slash": '/', "zero": '0', "one": '1',
	"two": '2', "three": '3', "four": '4', "five": '5', "six": '6', "seven": '7', "eight": '8',
	"nine": '9', "colon": ':', "semicolon": ';', "less": '<', "equal": '=', "greater": '>',
	"question": '?', "at": '@', "bracketleft": '[', "backslash": '\\', "bracketright": ']',
	"asciicircum": '^', "underscore": '_', "grave": '`', "braceleft": '{', "bar": '|',
	"braceright": '}', "asciitilde": '~', "quoteleft": '‘', "quoteright": '’', "quotedblleft": '“',
	"quotedblright": '”', "endash": '–', "emdash": '—', "bullet": '•', "ellipsis": '…',
	"periodcentered": '·', "copyright": '©', "registered": '®', "trademark": '™', "degree": '°',
	"minus": '−', "multiply": '×', "nbspace": ' ', "uni00A0": ' ', "middot": '·', "section": '§',
	"paragraph": '¶', "dagger": '†', "daggerdbl": '‡', "Euro": '€', "sterling": '£', "yen": '¥',
	"cent": '¢', "eacute": 'é', "egrave": 'è', "aacute": 'á', "agrave": 'à', "ccedilla": 'ç',
	"ntilde": 'ñ', "odieresis": 'ö', "udieresis": 'ü', "adieresis": 'ä', "oacute": 'ó',
	"uacute": 'ú', "iacute": 'í', "germandbls": 'ß', "arrowright": '→', "checkmark": '✓',
}

var ligatureRunes = map[string]rune{"ff": 'ﬀ', "fi": 'ﬁ', "fl": 'ﬂ', "ffi": 'ﬃ', "ffl": 'ﬄ'}

var ligatureExpansions = strings.NewReplacer("ﬀ", "ff", "ﬁ", "fi", "ﬂ", "fl", "ﬃ", "ffi", "ﬄ", "ffl")

func glyphNameRune(name string) (rune, bool) {
	if base, _, found := strings.Cut(name, "."); found && base != "" {
		name = base
	}
	if r, ok := glyphNames[name]; ok {
		return r, true
	}
	if r, ok := ligatureRunes[name]; ok {
		// Expanded back to letters by cleanExtractedText.
		return r, true
	}
	if utf8.RuneCountInString(name) == 1 {
		r, _ := utf8.DecodeRuneInString(name)
		return r, true
	}
	if strings.HasPrefix(name, "uni") && len(name) >= 7 {
		if v, err := strconv.ParseUint(name[3:7], 16, 32); err == nil {
			return rune(v), true
		}
	}
	if strings.HasPrefix(name, "u") && len(name) >= 5 && len(name) <= 7 {
		if v, err := strconv.ParseUint(name[1:], 16, 32); err == nil {
			return rune(v), true
		}
	}
	return 0, false
}
