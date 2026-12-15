package resumekit

import (
	"bytes"
	"compress/zlib"
	"encoding/ascii85"
	"io"
	"regexp"
	"sort"
	"strconv"
	"strings"
)

var pdfObjHeaderRe = regexp.MustCompile(`(\d+)\s+(\d+)\s+obj\b`)

// ---- lexer -----------------------------------------------------------------

func isPDFSpace(c byte) bool {
	return c == 0 || c == '\t' || c == '\n' || c == '\f' || c == '\r' || c == ' '
}

func isPDFDelimiter(c byte) bool {
	return strings.IndexByte("()<>[]{}/%", c) >= 0
}

type pdfToken struct {
	kind byte // 'n' number, '/' name, 's' string, '[' ']' '{' '}', 'd' <<, 'D' >>, 'k' keyword
	text string
	data []byte
	num  float64
}

type pdfLexer struct {
	b []byte
	i int
}

func (l *pdfLexer) skipSpace() {
	for l.i < len(l.b) {
		c := l.b[l.i]
		if isPDFSpace(c) {
			l.i++
			continue
		}
		if c == '%' {
			for l.i < len(l.b) && l.b[l.i] != '\n' && l.b[l.i] != '\r' {
				l.i++
			}
			continue
		}
		return
	}
}

func (l *pdfLexer) next() (pdfToken, bool) {
	for {
		l.skipSpace()
		if l.i >= len(l.b) {
			return pdfToken{}, false
		}
		c := l.b[l.i]
		switch {
		case c == '/':
			l.i++
			start := l.i
			for l.i < len(l.b) && !isPDFSpace(l.b[l.i]) && !isPDFDelimiter(l.b[l.i]) {
				l.i++
			}
			return pdfToken{kind: '/', text: decodePDFName(l.b[start:l.i])}, true
		case c == '(':
			return pdfToken{kind: 's', data: l.literalString()}, true
		case c == '<':
			if l.i+1 < len(l.b) && l.b[l.i+1] == '<' {
				l.i += 2
				return pdfToken{kind: 'd'}, true
			}
			return pdfToken{kind: 's', data: l.hexString()}, true
		case c == '>':
			if l.i+1 < len(l.b) && l.b[l.i+1] == '>' {
				l.i += 2
				return pdfToken{kind: 'D'}, true
			}
			l.i++
		case c == '[' || c == ']' || c == '{' || c == '}':
			l.i++
			return pdfToken{kind: c}, true
		case c == ')':
			l.i++
		default:
			start := l.i
			for l.i < len(l.b) && !isPDFSpace(l.b[l.i]) && !isPDFDelimiter(l.b[l.i]) {
				l.i++
			}
			if l.i == start {
				l.i++
				continue
			}
			word := l.b[start:l.i]
			if strings.IndexByte("+-.0123456789", word[0]) >= 0 {
				if f, err := strconv.ParseFloat(string(word), 64); err == nil {
					return pdfToken{kind: 'n', num: f}, true
				}
			}
			return pdfToken{kind: 'k', text: string(word)}, true
		}
	}
}

func decodePDFName(raw []byte) string {
	if bytes.IndexByte(raw, '#') < 0 {
		return string(raw)
	}
	out := make([]byte, 0, len(raw))
	for i := 0; i < len(raw); i++ {
		if raw[i] == '#' && i+2 < len(raw) {
			if v, err := strconv.ParseUint(string(raw[i+1:i+3]), 16, 8); err == nil {
				out = append(out, byte(v))
				i += 2
				continue
			}
		}
		out = append(out, raw[i])
	}
	return string(out)
}

func (l *pdfLexer) literalString() []byte {
	l.i++ // (
	depth := 1
	var out []byte
	for l.i < len(l.b) {
		c := l.b[l.i]
		l.i++
		switch c {
		case '\\':
			if l.i >= len(l.b) {
				return out
			}
			e := l.b[l.i]
			l.i++
			switch e {
			case 'n':
				out = append(out, '\n')
			case 'r':
				out = append(out, '\r')
			case 't':
				out = append(out, '\t')
			case 'b', 'f':
			case '\r':
				if l.i < len(l.b) && l.b[l.i] == '\n' {
					l.i++
				}
			case '\n':
			default:
				if e >= '0' && e <= '7' {
					v := int(e - '0')
					for k := 0; k < 2 && l.i < len(l.b) && l.b[l.i] >= '0' && l.b[l.i] <= '7'; k++ {
						v = v*8 + int(l.b[l.i]-'0')
						l.i++
					}
					out = append(out, byte(v))
				} else {
					out = append(out, e)
				}
			}
		case '(':
			depth++
			out = append(out, c)
		case ')':
			depth--
			if depth == 0 {
				return out
			}
			out = append(out, c)
		default:
			out = append(out, c)
		}
	}
	return out
}

func (l *pdfLexer) hexString() []byte {
	l.i++ // <
	var digits []byte
	for l.i < len(l.b) && l.b[l.i] != '>' {
		c := l.b[l.i]
		if (c >= '0' && c <= '9') || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F') {
			digits = append(digits, c)
		}
		l.i++
	}
	l.i++ // >
	if len(digits)%2 == 1 {
		digits = append(digits, '0')
	}
	out := make([]byte, len(digits)/2)
	for i := range out {
		v, _ := strconv.ParseUint(string(digits[2*i:2*i+2]), 16, 8)
		out[i] = byte(v)
	}
	return out
}

// value parses one PDF object (dictionaries, arrays, references, scalars).
func (l *pdfLexer) value(depth int) (any, bool) {
	if depth > 48 {
		return nil, false
	}
	t, ok := l.next()
	if !ok {
		return nil, false
	}
	switch t.kind {
	case 'n':
		save := l.i
		if t2, ok := l.next(); ok && t2.kind == 'n' {
			if t3, ok := l.next(); ok && t3.kind == 'k' && t3.text == "R" {
				return pdfRef{num: int(t.num), gen: int(t2.num)}, true
			}
		}
		l.i = save
		return t.num, true
	case '/':
		return pdfName(t.text), true
	case 's':
		return pdfString(t.data), true
	case '[':
		var arr pdfArray
		for len(arr) < 1_000_000 {
			l.skipSpace()
			if l.i >= len(l.b) {
				return arr, true
			}
			if l.b[l.i] == ']' {
				l.i++
				return arr, true
			}
			v, ok := l.value(depth + 1)
			if !ok {
				return arr, true
			}
			arr = append(arr, v)
		}
		return arr, true
	case 'd':
		dict := pdfDict{}
		for len(dict) < 100_000 {
			l.skipSpace()
			if l.i >= len(l.b) {
				return dict, true
			}
			if l.i+1 < len(l.b) && l.b[l.i] == '>' && l.b[l.i+1] == '>' {
				l.i += 2
				return dict, true
			}
			key, ok := l.next()
			if !ok {
				return dict, true
			}
			if key.kind == 'D' {
				return dict, true
			}
			if key.kind != '/' {
				continue
			}
			v, ok := l.value(depth + 1)
			if !ok {
				return dict, true
			}
			dict[key.text] = v
		}
		return dict, true
	case 'k':
		return pdfKeyword(t.text), true
	default:
		return nil, true
	}
}

// ---- object model ----------------------------------------------------------

func parsePDFFile(data []byte) *pdfFile {
	f := &pdfFile{objects: map[int]*pdfObject{}, budget: maxPDFDecodedBytes, fonts: map[int]*pdfFont{}, work: maxPDFWork}
	cursor := 0
	for _, m := range pdfObjHeaderRe.FindAllSubmatchIndex(data, maxPDFObjects) {
		if m[0] < cursor {
			continue
		}
		if m[0] > 0 && !isPDFSpace(data[m[0]-1]) && !isPDFDelimiter(data[m[0]-1]) {
			continue
		}
		num, err := strconv.Atoi(string(data[m[2]:m[3]]))
		if err != nil {
			continue
		}
		lx := &pdfLexer{b: data, i: m[1]}
		val, _ := lx.value(0)
		obj := &pdfObject{value: val}
		save := lx.i
		if t, ok := lx.next(); ok && t.kind == 'k' && t.text == "stream" {
			start := lx.i
			if start < len(data) && data[start] == '\r' {
				start++
			}
			if start < len(data) && data[start] == '\n' {
				start++
			}
			end := -1
			if dict, ok := val.(pdfDict); ok {
				if n, ok := dict["Length"].(float64); ok && n >= 0 && n <= float64(len(data)-start) {
					e := start + int(n)
					if e >= start && e <= len(data) {
						tail := data[e:min(e+32, len(data))]
						if bytes.HasPrefix(bytes.TrimLeft(tail, " \t\r\n\f\x00"), []byte("endstream")) {
							end = e
						}
					}
				}
			}
			if end < 0 {
				k := bytes.Index(data[start:], []byte("endstream"))
				if k < 0 {
					break
				}
				end = start + k
			}
			obj.hasStream = true
			obj.raw = data[start:end]
			cursor = end + len("endstream")
		} else {
			lx.i = save
			cursor = lx.i
		}
		f.objects[num] = obj
	}
	f.expandObjectStreams()
	return f
}

// expandObjectStreams loads the objects PDF 1.5+ packs into /ObjStm streams;
// font and page dictionaries usually live there.
func (f *pdfFile) expandObjectStreams() {
	nums := make([]int, 0, len(f.objects))
	for num := range f.objects {
		nums = append(nums, num)
	}
	sort.Ints(nums)
	for _, num := range nums {
		obj := f.objects[num]
		dict, ok := obj.value.(pdfDict)
		if !ok || !obj.hasStream || dict.name("Type") != "ObjStm" {
			continue
		}
		data := f.decode(obj)
		if data == nil {
			continue
		}
		count, _ := dict["N"].(float64)
		first, _ := dict["First"].(float64)
		lx := &pdfLexer{b: data}
		type entry struct{ num, off int }
		var entries []entry
		for i := 0; i < int(count) && i < 100_000; i++ {
			a, ok1 := lx.next()
			b, ok2 := lx.next()
			if !ok1 || !ok2 || a.kind != 'n' || b.kind != 'n' {
				break
			}
			entries = append(entries, entry{num: int(a.num), off: int(b.num)})
		}
		for _, e := range entries {
			if existing, ok := f.objects[e.num]; ok && existing.value != nil {
				continue
			}
			pos := int(first) + e.off
			if pos < 0 || pos >= len(data) {
				continue
			}
			vl := &pdfLexer{b: data, i: pos}
			if v, ok := vl.value(0); ok {
				f.objects[e.num] = &pdfObject{value: v}
			}
		}
	}
}

func (f *pdfFile) resolve(v any) any {
	for i := 0; i < 16; i++ {
		ref, ok := v.(pdfRef)
		if !ok {
			return v
		}
		obj := f.objects[ref.num]
		if obj == nil {
			return nil
		}
		v = obj.value
	}
	return nil
}

func (f *pdfFile) dict(v any) pdfDict {
	d, _ := f.resolve(v).(pdfDict)
	return d
}

func (f *pdfFile) streamOf(v any) (*pdfObject, pdfDict) {
	ref, ok := v.(pdfRef)
	if !ok {
		return nil, nil
	}
	obj := f.objects[ref.num]
	if obj == nil || !obj.hasStream {
		return nil, nil
	}
	d, _ := obj.value.(pdfDict)
	return obj, d
}

const maxPDFFilterChain = 4

func pdfFilterNames(v any) ([]string, bool) {
	switch t := v.(type) {
	case nil:
		return nil, true
	case pdfName:
		return []string{string(t)}, true
	case pdfArray:
		if len(t) > maxPDFFilterChain {
			return nil, false
		}
		out := make([]string, 0, len(t))
		for _, item := range t {
			if n, ok := item.(pdfName); ok {
				out = append(out, string(n))
			}
		}
		return out, true
	}
	return nil, true
}

func decodeASCIIHexBounded(data []byte, limit int64) ([]byte, bool) {
	if limit < 0 {
		return nil, false
	}
	initCap := len(data)/2 + 1
	if int64(initCap) > limit {
		initCap = int(limit)
	}
	out := make([]byte, 0, initCap)
	var hi byte
	haveHi := false
	for _, c := range data {
		if c == '>' {
			break
		}
		var v byte
		switch {
		case c >= '0' && c <= '9':
			v = c - '0'
		case c >= 'a' && c <= 'f':
			v = c - 'a' + 10
		case c >= 'A' && c <= 'F':
			v = c - 'A' + 10
		default:
			continue
		}
		if !haveHi {
			hi = v
			haveHi = true
			continue
		}
		if int64(len(out)) >= limit {
			return nil, false
		}
		out = append(out, (hi<<4)|v)
		haveHi = false
	}
	if haveHi {
		if int64(len(out)) >= limit {
			return nil, false
		}
		out = append(out, hi<<4)
	}
	return out, true
}

func (f *pdfFile) decode(obj *pdfObject) []byte {
	if obj == nil || !obj.hasStream {
		return nil
	}
	if obj.tried {
		return obj.decoded
	}
	obj.tried = true
	if f.budget <= 0 || f.work <= 0 {
		return nil
	}
	dict, _ := obj.value.(pdfDict)
	filters, ok := pdfFilterNames(f.resolve(dict["Filter"]))
	if !ok || len(filters) > maxPDFFilterChain {
		return nil
	}
	// A stream that would decode past the remaining budget is skipped on its
	// own; the budget stays for later streams. The bytes inflated before the
	// overflow was seen are charged to the work budget, so many oversized
	// streams cannot each re-spend the whole decode budget.
	data := obj.raw
	for i, filter := range filters {
		switch filter {
		case "FlateDecode", "Fl":
			zr, err := zlib.NewReader(bytes.NewReader(data))
			if err != nil {
				return nil
			}
			out, _ := io.ReadAll(io.LimitReader(zr, f.budget+1))
			_ = zr.Close()
			if int64(len(out)) > f.budget {
				f.spend(len(out))
				return nil
			}
			if len(out) == 0 {
				return nil
			}
			data = out
		case "ASCIIHexDecode", "AHx":
			out, ok := decodeASCIIHexBounded(data, f.budget)
			if !ok {
				f.spend(len(data))
				return nil
			}
			data = out
		case "ASCII85Decode", "A85":
			trimmed := bytes.TrimSpace(data)
			trimmed = bytes.TrimPrefix(trimmed, []byte("<~"))
			if i := bytes.Index(trimmed, []byte("~>")); i >= 0 {
				trimmed = trimmed[:i]
			}
			bound := ascii85DecodedBound(trimmed)
			if bound > f.budget {
				return nil
			}
			// Decode stops early unless 4 bytes of room remain at every step.
			out := make([]byte, bound+4)
			n, _, err := ascii85.Decode(out, trimmed, true)
			if err != nil {
				return nil
			}
			data = out[:n]
		default:
			return nil
		}
		// Intermediate stage output never reaches the decode budget, so charge
		// it to work; otherwise a chain that inflates and then shrinks could
		// redo a budget-sized inflate per stream for free.
		if i < len(filters)-1 && !f.spend(len(data)) {
			return nil
		}
	}
	if int64(len(data)) > f.budget {
		return nil
	}
	f.budget -= int64(len(data))
	obj.decoded = data
	return data
}

// ascii85DecodedBound is the most bytes ascii85.Decode can produce from src:
// 4 per 'z', 4 per full 5-char group, and k-1 for a final k-char group.
// Bytes <= ' ' are skipped by the decoder and count for nothing.
func ascii85DecodedBound(src []byte) int64 {
	var zs, others int64
	for _, b := range src {
		switch {
		case b <= ' ':
		case b == 'z':
			zs++
		default:
			others++
		}
	}
	bound := 4*zs + others/5*4
	if rem := others % 5; rem > 1 {
		bound += rem - 1
	}
	return bound
}
