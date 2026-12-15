package resumekit

import (
	"bytes"
	"errors"
	"math"
	"strings"
	"unicode"
	"unicode/utf8"
)

// The fallback PDF reader. It is dependency-free on purpose and only runs when
// the hardened Python extractor is unreachable, so it reads conservatively:
// text comes only from page content streams (and the form XObjects they draw),
// decoded through each font's ToUnicode map or simple encoding. Font programs,
// images, CMaps, metadata, and anything else that merely contains parentheses
// never reach the output.
const (
	maxPDFObjects      = 50_000
	maxPDFDecodedBytes = 8 << 20
	maxPDFTextRunes    = 200_000
	maxPDFFormDepth    = 3
	maxPDFPages        = 500
	maxCMapEntries     = 200_000
	// maxPDFWork bounds everything one file can make the reader do beyond
	// decoding: a content stream is charged its length each time it runs, a
	// ToUnicode range or CID width range each code it spans. Without it a
	// few hundred bytes of compressed "/X Do" drawing forms that draw forms,
	// or a CMap repeating <0000> <FFFF> ranges, kept a core busy for hours.
	maxPDFWork = 4 * maxPDFDecodedBytes
	// pdfCodeCost is what one code of a range costs against maxPDFWork: it
	// allocates and fills a map entry, far more than lexing a byte.
	pdfCodeCost = 8
)

// ErrUnreadableDocument means the file opened but held no text a reader can
// use: a scan, an image-only PDF, or fonts with no way back to Unicode.
var ErrUnreadableDocument = errors.New("no readable text")

// ErrEncryptedDocument means the PDF is password protected.
var ErrEncryptedDocument = errors.New("document is encrypted")

type (
	pdfName    string
	pdfString  []byte
	pdfKeyword string
	pdfArray   []any
	pdfDict    map[string]any
	pdfRef     struct{ num, gen int }
)

func (d pdfDict) name(key string) string {
	if n, ok := d[key].(pdfName); ok {
		return string(n)
	}
	return ""
}

type pdfObject struct {
	value     any
	raw       []byte
	hasStream bool
	decoded   []byte
	tried     bool
}

type pdfFile struct {
	objects map[int]*pdfObject
	budget  int64
	fonts   map[int]*pdfFont
	work    int64
}

// spend charges n units against the file's work budget and reports whether
// they were available; once it runs out the reader stops interpreting.
func (f *pdfFile) spend(n int) bool {
	if n < 0 || int64(n) > f.work {
		f.work = 0
		return false
	}
	f.work -= int64(n)
	return true
}

// ---- content streams -------------------------------------------------------

type pdfMatrix [6]float64

var pdfIdentity = pdfMatrix{1, 0, 0, 1, 0, 0}

// mul returns m × n (apply m, then n), the order PDF composes matrices in.
func (m pdfMatrix) mul(n pdfMatrix) pdfMatrix {
	return pdfMatrix{
		m[0]*n[0] + m[1]*n[2], m[0]*n[1] + m[1]*n[3],
		m[2]*n[0] + m[3]*n[2], m[2]*n[1] + m[3]*n[3],
		m[4]*n[0] + m[5]*n[2] + n[4], m[4]*n[1] + m[5]*n[3] + n[5],
	}
}

func translateMatrix(tx, ty float64) pdfMatrix { return pdfMatrix{1, 0, 0, 1, tx, ty} }

// pdfTextWriter lays shown text out in reading order: a new line when the pen
// drops to another baseline, a space when it jumps forward by more than a
// fraction of an em, and nothing for kerning-sized nudges.
type pdfTextWriter struct {
	// sink, when set, also receives every run with its font, colour and
	// position, plus the page's rules; text output is unchanged by it.
	sink         *pdfLayoutSink
	out          strings.Builder
	runes        int
	have         bool
	lastX, lastY float64 // device-space pen position after the last run
	lastSize     float64
	breakPending bool
	lastWasSpace bool
}

func (w *pdfTextWriter) full() bool { return w.runes >= maxPDFTextRunes }

// pageBreak forces the next run onto a new line.
func (w *pdfTextWriter) pageBreak() {
	if w.out.Len() > 0 {
		w.breakPending = true
	}
	w.have = false
}

func (w *pdfTextWriter) place(text string, x, y, size, endX float64) {
	if text == "" || w.full() {
		if text == "" && w.have {
			w.lastX = endX
		}
		return
	}
	if math.IsNaN(x) || math.IsInf(x, 0) || math.IsNaN(y) || math.IsInf(y, 0) ||
		math.IsNaN(size) || math.IsInf(size, 0) || math.IsNaN(endX) || math.IsInf(endX, 0) {
		return
	}
	if size <= 0 {
		size = 10
	}
	sep := ""
	switch {
	case w.breakPending:
		sep = "\n"
	case w.have:
		lineTol := math.Max(size, w.lastSize) * 0.45
		gap := x - w.lastX
		switch {
		case math.Abs(y-w.lastY) > lineTol:
			sep = "\n"
		case gap > size*0.18 || gap < -size*1.5:
			sep = " "
		}
	}
	first, _ := utf8.DecodeRuneInString(text)
	if sep == " " && (w.lastWasSpace || unicode.IsSpace(first)) {
		sep = ""
	}
	if sep != "" && w.out.Len() > 0 {
		w.out.WriteString(sep)
	}
	w.breakPending = false
	w.out.WriteString(text)
	w.runes += utf8.RuneCountInString(text)
	last, _ := utf8.DecodeLastRuneInString(text)
	w.lastWasSpace = unicode.IsSpace(last)
	w.have = true
	w.lastX, w.lastY, w.lastSize = endX, y, size
}

type pdfResources struct {
	fonts      pdfDict
	xobject    pdfDict
	colorSpace pdfDict
}

func (f *pdfFile) resources(v any) pdfResources {
	res := f.dict(v)
	if res == nil {
		return pdfResources{}
	}
	return pdfResources{fonts: f.dict(res["Font"]), xobject: f.dict(res["XObject"]), colorSpace: f.dict(res["ColorSpace"])}
}

func operandNumber(stack []any, i int) float64 {
	if i < 0 || i >= len(stack) {
		return 0
	}
	n, _ := stack[i].(float64)
	return n
}

func operandMatrix(stack []any) (pdfMatrix, bool) {
	if len(stack) < 6 {
		return pdfMatrix{}, false
	}
	var m pdfMatrix
	for i := 0; i < 6; i++ {
		v, ok := stack[len(stack)-6+i].(float64)
		if !ok {
			return pdfMatrix{}, false
		}
		m[i] = v
	}
	return m, true
}

type pdfTextState struct {
	font    *pdfFont
	size    float64
	charSp  float64
	wordSp  float64
	hScale  float64
	leading float64
	rise    float64
	tm, lm  pdfMatrix
	ctm     pdfMatrix
	gsStack []pdfGState
	// Graphics state only the layout sink reads.
	fill, stroke           pdfColor
	fillComps, strokeComps int
	lineWidth              float64
	renderMode             int
	path                   pdfPath
}

// pageContent joins a page's content streams into one: PDF treats a Contents
// array as a single stream, so state set in one part holds in the next.
func pageContent(bodies [][]byte, streams *int) []byte {
	var out []byte
	for _, body := range bodies {
		if *streams >= maxPDFStreams {
			break
		}
		*streams++
		out = append(out, body...)
		out = append(out, '\n')
	}
	return out
}

// pdfInvisible is a text render mode that paints nothing (3, or 7: clip only).
func pdfInvisible(mode int) bool { return mode == 3 || mode == 7 }

// runContent interprets one content stream. A form XObject passes its
// caller's state as parent: a form inherits the graphics and text state it is
// drawn with.
func (f *pdfFile) runContent(data []byte, res pdfResources, w *pdfTextWriter, ctm pdfMatrix, depth int, seen map[int]bool, parent *pdfTextState) {
	// A run costs at least a little even when its stream is empty, so a form
	// drawn many times over is charged for every time.
	if !f.spend(len(data) + 256) {
		return
	}
	lx := &pdfLexer{b: data}
	st := &pdfTextState{hScale: 1, tm: pdfIdentity, lm: pdfIdentity, ctm: ctm, fillComps: 1, strokeComps: 1, lineWidth: 1}
	if parent != nil {
		st.font, st.size, st.charSp, st.wordSp = parent.font, parent.size, parent.charSp, parent.wordSp
		st.hScale, st.leading, st.rise = parent.hScale, parent.leading, parent.rise
		st.fill, st.stroke, st.fillComps, st.strokeComps = parent.fill, parent.stroke, parent.fillComps, parent.strokeComps
		st.lineWidth, st.renderMode = parent.lineWidth, parent.renderMode
	}
	var stack []any
	show := func(s pdfString) {
		run := st.font.run(s)
		trm := pdfMatrix{st.size * st.hScale, 0, 0, st.size, 0, st.rise}.mul(st.tm).mul(st.ctm)
		x, y := trm[4], trm[5]
		size := math.Hypot(trm[2], trm[3])
		advance := (run.width/1000*st.size + float64(run.glyphs)*st.charSp + float64(run.spaces)*st.wordSp) * st.hScale
		st.tm = translateMatrix(advance, 0).mul(st.tm)
		end := pdfMatrix{1, 0, 0, 1, 0, st.rise}.mul(st.tm).mul(st.ctm)
		w.place(run.text, x, y, size, end[4])
		if w.sink != nil && !pdfInvisible(st.renderMode) {
			w.sink.addRun(run.text, trm, size, end[4], st.font, st.fill)
		}
	}
	for !w.full() {
		t, ok := lx.next()
		if !ok {
			return
		}
		switch t.kind {
		case 'n':
			stack = append(stack, t.num)
		case '/':
			stack = append(stack, pdfName(t.text))
		case 's':
			stack = append(stack, pdfString(t.data))
		case '[':
			var arr pdfArray
			for {
				it, ok := lx.next()
				if !ok || it.kind == ']' {
					break
				}
				switch it.kind {
				case 's':
					arr = append(arr, pdfString(it.data))
				case 'n':
					arr = append(arr, it.num)
				}
			}
			stack = append(stack, arr)
		case 'd':
			// Inline dictionaries (marked-content properties) carry no page text.
			nested := 1
			for nested > 0 {
				it, ok := lx.next()
				if !ok {
					break
				}
				if it.kind == 'd' {
					nested++
				} else if it.kind == 'D' {
					nested--
				}
			}
			stack = append(stack, nil)
		case 'k':
			n := len(stack)
			switch t.text {
			case "BI":
				// Skip inline image data up to its EI marker.
				for lx.i < len(lx.b) {
					k := bytes.Index(lx.b[lx.i:], []byte("EI"))
					if k < 0 {
						lx.i = len(lx.b)
						break
					}
					p := lx.i + k
					lx.i = p + 2
					if (p == 0 || isPDFSpace(lx.b[p-1])) && (p+2 >= len(lx.b) || isPDFSpace(lx.b[p+2])) {
						break
					}
				}
			case "q":
				if len(st.gsStack) < 64 {
					st.gsStack = append(st.gsStack, pdfGState{
						ctm: st.ctm, fill: st.fill, stroke: st.stroke,
						fillComps: st.fillComps, strokeComps: st.strokeComps, lineWidth: st.lineWidth,
						renderMode: st.renderMode,
					})
				}
			case "Q":
				if k := len(st.gsStack); k > 0 {
					g := st.gsStack[k-1]
					st.ctm, st.fill, st.stroke, st.lineWidth = g.ctm, g.fill, g.stroke, g.lineWidth
					st.fillComps, st.strokeComps = g.fillComps, g.strokeComps
					st.renderMode = g.renderMode
					st.gsStack = st.gsStack[:k-1]
				}
			case "cm":
				if m, ok := operandMatrix(stack); ok {
					st.ctm = m.mul(st.ctm)
				}
			case "BT":
				st.tm, st.lm = pdfIdentity, pdfIdentity
			case "Tf":
				if n >= 2 {
					if name, ok := stack[n-2].(pdfName); ok && res.fonts != nil {
						st.font = f.fontFor(res.fonts[string(name)])
					}
					st.size = operandNumber(stack, n-1)
				}
			case "Tc":
				st.charSp = operandNumber(stack, n-1)
			case "Tw":
				st.wordSp = operandNumber(stack, n-1)
			case "Tz":
				st.hScale = operandNumber(stack, n-1) / 100
			case "TL":
				st.leading = operandNumber(stack, n-1)
			case "Ts":
				st.rise = operandNumber(stack, n-1)
			case "Td", "TD":
				tx, ty := operandNumber(stack, n-2), operandNumber(stack, n-1)
				if t.text == "TD" {
					st.leading = -ty
				}
				st.lm = translateMatrix(tx, ty).mul(st.lm)
				st.tm = st.lm
			case "Tm":
				if m, ok := operandMatrix(stack); ok {
					st.tm, st.lm = m, m
				}
			case "T*":
				st.lm = translateMatrix(0, -st.leading).mul(st.lm)
				st.tm = st.lm
			case "Tj":
				if n > 0 {
					if s, ok := stack[n-1].(pdfString); ok {
						show(s)
					}
				}
			case "'", "\"":
				if t.text == "\"" && n >= 3 {
					st.wordSp = operandNumber(stack, n-3)
					st.charSp = operandNumber(stack, n-2)
				}
				st.lm = translateMatrix(0, -st.leading).mul(st.lm)
				st.tm = st.lm
				if n > 0 {
					if s, ok := stack[n-1].(pdfString); ok {
						show(s)
					}
				}
			case "TJ":
				if n > 0 {
					if arr, ok := stack[n-1].(pdfArray); ok {
						for _, item := range arr {
							switch v := item.(type) {
							case pdfString:
								show(v)
							case float64:
								st.tm = translateMatrix(-v/1000*st.size*st.hScale, 0).mul(st.tm)
							}
						}
					}
				}
			case "Tr":
				st.renderMode = int(operandNumber(stack, n-1))
			default:
				if w.sink != nil {
					st.layoutOperator(t.text, stack, res, w.sink, f)
				}
			case "Do":
				if depth < maxPDFFormDepth && n > 0 && res.xobject != nil {
					if name, ok := stack[n-1].(pdfName); ok {
						ref, _ := res.xobject[string(name)].(pdfRef)
						obj, dict := f.streamOf(ref)
						if w.sink != nil && dict.name("Subtype") == "Image" {
							w.sink.images++
						}
						if obj != nil && dict.name("Subtype") == "Form" && !seen[ref.num] {
							seen[ref.num] = true
							formRes := res
							if dict["Resources"] != nil {
								formRes = f.resources(dict["Resources"])
							}
							formCTM := st.ctm
							if arr, ok := f.resolve(dict["Matrix"]).(pdfArray); ok && len(arr) == 6 {
								var m pdfMatrix
								valid := true
								for i := range m {
									v, ok := f.resolve(arr[i]).(float64)
									if !ok {
										valid = false
										break
									}
									m[i] = v
								}
								if valid {
									formCTM = m.mul(st.ctm)
								}
							}
							if body := f.decode(obj); body != nil {
								f.runContent(body, formRes, w, formCTM, depth+1, seen, st)
							}
							delete(seen, ref.num)
						}
					}
				}
			}
			stack = stack[:0]
		}
		if len(stack) > 4096 {
			stack = stack[:0]
		}
	}
}
