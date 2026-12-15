package resumekit

import (
	"bytes"
	"fmt"
	"math"
	"sort"
	"strings"
)

// The layout reader walks the same content streams as extractPDFText but keeps
// what the text reader throws away: each run's font, size, fill colour and
// position, the thin rules drawn under headings, and how many images a page
// paints. The résumé studio uses it to rebuild the file's own look.
const (
	maxPDFLayoutPages     = 4
	maxPDFLayoutRuns      = 8_000
	maxPDFLayoutRules     = 400
	maxPDFLayoutPathParts = 256
	// A horizontal rule is a filled bar or stroked line at least this long and
	// at most this thick, in points.
	pdfRuleMinWidth     = 60.0
	pdfRuleMaxThickness = 2.5
)

// PDFLayout is the styled reading of a PDF, in points with the origin at the
// top-left of each page.
type PDFLayout struct {
	PageCount int
	Pages     []PDFLayoutPage
	Truncated bool
}

type PDFLayoutPage struct {
	Width, Height float64
	Runs          []PDFStyledRun
	Rules         []PDFRule
	Images        int
}

// PDFStyledRun is one shown string. Baseline is measured down from the top of
// the page; X and EndX from its left edge.
type PDFStyledRun struct {
	Text     string
	X, EndX  float64
	Baseline float64
	Size     float64
	// Font is the BaseFont as written ("ABCDEF+Calibri-Bold").
	Font   string
	Bold   bool
	Italic bool
	Serif  bool
	Mono   bool
	Color  [3]uint8
}

type PDFRule struct {
	X, Y, W   float64 // Y is the rule's centre, down from the top of the page
	Thickness float64
	Color     [3]uint8
}

type pdfColor [3]float64

func (c pdfColor) rgb8() [3]uint8 {
	var out [3]uint8
	for i, v := range c {
		out[i] = uint8(math.Round(math.Max(0, math.Min(1, v)) * 255))
	}
	return out
}

type pdfGState struct {
	ctm                    pdfMatrix
	fill, stroke           pdfColor
	fillComps, strokeComps int
	lineWidth              float64
	renderMode             int
}

// finite reports whether every value is a real number: a hostile or broken
// file can carry Inf (or overflow to it), and NaN slips past comparisons and
// then fails JSON encoding.
func finite(values ...float64) bool {
	for _, v := range values {
		if math.IsNaN(v) || math.IsInf(v, 0) {
			return false
		}
	}
	return true
}

type pdfPoint struct{ x, y float64 }

type pdfPath struct {
	rects      [][4]pdfPoint
	segments   [][2]pdfPoint
	cur, start pdfPoint
	parts      int
}

func (p *pdfPath) reset() { *p = pdfPath{} }

func (m pdfMatrix) apply(x, y float64) pdfPoint {
	return pdfPoint{x*m[0] + y*m[2] + m[4], x*m[1] + y*m[3] + m[5]}
}

// readFontDescriptor records the descriptor's style flags and weight.
func (f *pdfFile) readFontDescriptor(font *pdfFont, v any) {
	desc := f.dict(v)
	if font == nil || desc == nil {
		return
	}
	if flags, ok := f.resolve(desc["Flags"]).(float64); ok {
		font.flags = int(flags)
	}
	if weight, ok := f.resolve(desc["FontWeight"]).(float64); ok {
		font.weight = weight
	}
	if font.baseName == "" {
		font.baseName = desc.name("FontName")
	}
}

func colorFromComponents(stack []any, comps int) (pdfColor, bool) {
	nums := make([]float64, 0, 4)
	for i := len(stack) - 1; i >= 0 && len(nums) < 4; i-- {
		n, ok := stack[i].(float64)
		if !ok {
			break
		}
		nums = append([]float64{n}, nums...)
	}
	if comps <= 0 || len(nums) < comps {
		return pdfColor{}, false
	}
	nums = nums[len(nums)-comps:]
	switch comps {
	case 1:
		return pdfColor{nums[0], nums[0], nums[0]}, true
	case 3:
		return pdfColor{nums[0], nums[1], nums[2]}, true
	case 4:
		c, m, y, k := nums[0], nums[1], nums[2], nums[3]
		return pdfColor{(1 - c) * (1 - k), (1 - m) * (1 - k), (1 - y) * (1 - k)}, true
	}
	return pdfColor{}, false
}

// colorSpaceComponents is how many numbers a colour in the named space takes;
// 0 for spaces the reader cannot turn into RGB (spot colours, patterns,
// indexed palettes), which then read as black.
func (f *pdfFile) colorSpaceComponents(name string, res pdfResources) int {
	switch name {
	case "DeviceGray", "G", "CalGray":
		return 1
	case "DeviceRGB", "RGB", "CalRGB":
		return 3
	case "DeviceCMYK", "CMYK":
		return 4
	}
	if res.colorSpace == nil {
		return 0
	}
	arr, ok := f.resolve(res.colorSpace[name]).(pdfArray)
	if !ok || len(arr) == 0 {
		if n, ok := f.resolve(res.colorSpace[name]).(pdfName); ok && string(n) != name {
			return f.colorSpaceComponents(string(n), pdfResources{})
		}
		return 0
	}
	kind, _ := f.resolve(arr[0]).(pdfName)
	switch kind {
	case "CalGray":
		return 1
	case "CalRGB":
		return 3
	case "ICCBased":
		if len(arr) > 1 {
			if _, dict := f.streamOf(arr[1]); dict != nil {
				if n, ok := f.resolve(dict["N"]).(float64); ok && (n == 1 || n == 3 || n == 4) {
					return int(n)
				}
			}
		}
	}
	return 0
}

// layoutOperator updates the colour, line-width and path state the layout
// sink reads. Text extraction never calls it.
func (st *pdfTextState) layoutOperator(op string, stack []any, res pdfResources, sink *pdfLayoutSink, f *pdfFile) {
	n := len(stack)
	switch op {
	case "g", "rg", "k":
		comps := map[string]int{"g": 1, "rg": 3, "k": 4}[op]
		if c, ok := colorFromComponents(stack, comps); ok {
			st.fill, st.fillComps = c, comps
		}
	case "G", "RG", "K":
		comps := map[string]int{"G": 1, "RG": 3, "K": 4}[op]
		if c, ok := colorFromComponents(stack, comps); ok {
			st.stroke, st.strokeComps = c, comps
		}
	case "cs", "CS":
		comps := 0
		if n > 0 {
			if name, ok := stack[n-1].(pdfName); ok {
				comps = f.colorSpaceComponents(string(name), res)
			}
		}
		if op == "cs" {
			st.fill, st.fillComps = pdfColor{}, comps
		} else {
			st.stroke, st.strokeComps = pdfColor{}, comps
		}
	case "sc", "scn":
		if c, ok := colorFromComponents(stack, st.fillComps); ok {
			st.fill = c
		} else {
			st.fill = pdfColor{}
		}
	case "SC", "SCN":
		if c, ok := colorFromComponents(stack, st.strokeComps); ok {
			st.stroke = c
		} else {
			st.stroke = pdfColor{}
		}
	case "w":
		st.lineWidth = operandNumber(stack, n-1)
	case "m":
		p := st.ctm.apply(operandNumber(stack, n-2), operandNumber(stack, n-1))
		st.path.cur, st.path.start = p, p
	case "l":
		p := st.ctm.apply(operandNumber(stack, n-2), operandNumber(stack, n-1))
		if st.path.parts < maxPDFLayoutPathParts {
			st.path.segments = append(st.path.segments, [2]pdfPoint{st.path.cur, p})
			st.path.parts++
		}
		st.path.cur = p
	case "c":
		st.path.cur = st.ctm.apply(operandNumber(stack, n-2), operandNumber(stack, n-1))
	case "v", "y":
		st.path.cur = st.ctm.apply(operandNumber(stack, n-2), operandNumber(stack, n-1))
	case "h":
		if st.path.parts < maxPDFLayoutPathParts {
			st.path.segments = append(st.path.segments, [2]pdfPoint{st.path.cur, st.path.start})
			st.path.parts++
		}
		st.path.cur = st.path.start
	case "re":
		x, y := operandNumber(stack, n-4), operandNumber(stack, n-3)
		w, h := operandNumber(stack, n-2), operandNumber(stack, n-1)
		if st.path.parts < maxPDFLayoutPathParts {
			st.path.rects = append(st.path.rects, [4]pdfPoint{
				st.ctm.apply(x, y), st.ctm.apply(x+w, y), st.ctm.apply(x+w, y+h), st.ctm.apply(x, y+h),
			})
			st.path.parts++
		}
		st.path.cur = st.ctm.apply(x, y)
		st.path.start = st.path.cur
	case "f", "F", "f*":
		sink.fillPath(&st.path, st.fill)
		st.path.reset()
	case "B", "B*", "b", "b*":
		sink.fillPath(&st.path, st.fill)
		sink.strokePath(&st.path, st.stroke, st.lineWidth*math.Sqrt(math.Abs(st.ctm[0]*st.ctm[3]-st.ctm[1]*st.ctm[2])), false)
		st.path.reset()
	case "S", "s":
		sink.strokePath(&st.path, st.stroke, st.lineWidth*math.Sqrt(math.Abs(st.ctm[0]*st.ctm[3]-st.ctm[1]*st.ctm[2])), true)
		st.path.reset()
	case "n":
		st.path.reset()
	}
}

// pdfLayoutSink collects one page's runs and rules in device space.
type pdfLayoutSink struct {
	runs   []PDFStyledRun
	rules  []PDFRule
	images int
	// device-space y is flipped against top once the page box is known.
	total *int
}

func (s *pdfLayoutSink) addRun(text string, trm pdfMatrix, size, endX float64, font *pdfFont, fill pdfColor) {
	if s.total != nil && *s.total >= maxPDFLayoutRuns {
		return
	}
	if strings.TrimSpace(text) == "" {
		return
	}
	if !finite(trm[0], trm[1], trm[2], trm[3], trm[4], trm[5], size, endX) {
		return
	}
	// Rotated or vertical text (watermarks, sidebars set sideways) is left out.
	if math.Abs(trm[1]) > 0.1*math.Abs(trm[0])+0.01 {
		return
	}
	run := PDFStyledRun{Text: text, X: trm[4], EndX: endX, Baseline: trm[5], Size: size, Color: fill.rgb8()}
	if font != nil {
		run.Font = font.baseName
		lower := strings.ToLower(font.baseName)
		run.Bold = font.flags&(1<<18) != 0 || font.weight >= 600 ||
			containsAny(lower, "bold", "black", "heavy", "semibold", "demibold", "extrabold")
		run.Italic = font.flags&(1<<6) != 0 || containsAny(lower, "italic", "oblique")
		run.Mono = font.flags&1 != 0 || containsAny(lower, "courier", "mono", "consolas")
		run.Serif = !run.Mono && font.flags&2 != 0
	}
	s.runs = append(s.runs, run)
	if s.total != nil {
		*s.total++
	}
}

func containsAny(s string, parts ...string) bool {
	for _, part := range parts {
		if strings.Contains(s, part) {
			return true
		}
	}
	return false
}

func (s *pdfLayoutSink) addRule(x0, x1, y, thickness float64, color pdfColor) {
	if len(s.rules) >= maxPDFLayoutRules || !finite(x0, x1, y, thickness) {
		return
	}
	if x1 < x0 {
		x0, x1 = x1, x0
	}
	if x1-x0 < pdfRuleMinWidth || thickness > pdfRuleMaxThickness || thickness < 0 {
		return
	}
	s.rules = append(s.rules, PDFRule{X: x0, Y: y, W: x1 - x0, Thickness: math.Max(thickness, 0.25), Color: color.rgb8()})
}

func rectBounds(r [4]pdfPoint) (x0, y0, x1, y1 float64) {
	x0, y0, x1, y1 = r[0].x, r[0].y, r[0].x, r[0].y
	for _, p := range r[1:] {
		x0, x1 = math.Min(x0, p.x), math.Max(x1, p.x)
		y0, y1 = math.Min(y0, p.y), math.Max(y1, p.y)
	}
	return
}

func (s *pdfLayoutSink) fillPath(path *pdfPath, fill pdfColor) {
	for _, r := range path.rects {
		x0, y0, x1, y1 := rectBounds(r)
		if y1-y0 <= pdfRuleMaxThickness {
			s.addRule(x0, x1, (y0+y1)/2, y1-y0, fill)
		}
	}
	// A thin closed shape drawn with m/l/h (some writers' rules) counts too.
	if len(path.rects) == 0 && len(path.segments) >= 3 {
		x0, y0, x1, y1 := path.segments[0][0].x, path.segments[0][0].y, path.segments[0][0].x, path.segments[0][0].y
		for _, seg := range path.segments {
			for _, p := range seg {
				x0, x1 = math.Min(x0, p.x), math.Max(x1, p.x)
				y0, y1 = math.Min(y0, p.y), math.Max(y1, p.y)
			}
		}
		if y1-y0 <= pdfRuleMaxThickness {
			s.addRule(x0, x1, (y0+y1)/2, y1-y0, fill)
		}
	}
}

func (s *pdfLayoutSink) strokePath(path *pdfPath, stroke pdfColor, width float64, includeRects bool) {
	for _, seg := range path.segments {
		if math.Abs(seg[0].y-seg[1].y) < 0.5 {
			s.addRule(seg[0].x, seg[1].x, seg[0].y, width, stroke)
		}
	}
	if !includeRects {
		return
	}
	for _, r := range path.rects {
		x0, y0, x1, y1 := rectBounds(r)
		if y1-y0 <= pdfRuleMaxThickness {
			s.addRule(x0, x1, (y0+y1)/2, math.Max(y1-y0, width), stroke)
		}
	}
}

// pageBox is the page's MediaBox, US Letter when it is missing or malformed.
func (f *pdfFile) pageBox(v any) (x0, y0, x1, y1 float64) {
	arr, ok := f.resolve(v).(pdfArray)
	if ok && len(arr) == 4 {
		var vals [4]float64
		valid := true
		for i := range vals {
			n, ok := f.resolve(arr[i]).(float64)
			if !ok {
				valid = false
				break
			}
			vals[i] = n
		}
		if valid && finite(vals[:]...) && math.Abs(vals[2]-vals[0]) > 72 && math.Abs(vals[3]-vals[1]) > 72 &&
			math.Abs(vals[2]-vals[0]) < 14_400 && math.Abs(vals[3]-vals[1]) < 14_400 {
			return math.Min(vals[0], vals[2]), math.Min(vals[1], vals[3]), math.Max(vals[0], vals[2]), math.Max(vals[1], vals[3])
		}
	}
	return 0, 0, 612, 792
}

// ExtractPDFLayout reads up to the first four pages of a PDF with each run's
// style and position. It never panics: a malformed file is an error.
func ExtractPDFLayout(data []byte) (layout *PDFLayout, err error) {
	defer func() {
		if recovered := recover(); recovered != nil {
			layout, err = nil, fmt.Errorf("pdf layout: %v", recovered)
		}
	}()
	if !bytes.HasPrefix(bytes.TrimSpace(data), []byte("%PDF-")) {
		return nil, fmt.Errorf("file content does not match PDF signature")
	}
	if bytes.Contains(data, []byte("/Encrypt")) {
		return nil, ErrEncryptedDocument
	}
	f := parsePDFFile(data)
	pages := f.pages()
	layout = &PDFLayout{PageCount: len(pages)}
	total := 0
	streams := 0
	for i, page := range pages {
		if i >= maxPDFLayoutPages {
			layout.Truncated = true
			break
		}
		x0, y0, x1, y1 := f.pageBox(page["MediaBox"])
		sink := &pdfLayoutSink{total: &total}
		w := &pdfTextWriter{sink: sink}
		res := f.resources(page["Resources"])
		if total < maxPDFLayoutRuns {
			if body := pageContent(f.contentStreams(page["Contents"]), &streams); len(body) > 0 {
				f.runContent(body, res, w, pdfIdentity, 0, map[int]bool{}, nil)
			}
		}
		out := PDFLayoutPage{Width: x1 - x0, Height: y1 - y0, Images: sink.images}
		for _, run := range sink.runs {
			run.X -= x0
			run.EndX -= x0
			run.Baseline = y1 - run.Baseline
			if run.Baseline < -run.Size || run.Baseline > out.Height+run.Size || run.X > out.Width || run.EndX < 0 {
				continue
			}
			out.Runs = append(out.Runs, run)
		}
		for _, rule := range sink.rules {
			rule.X -= x0
			rule.Y = y1 - rule.Y
			if rule.Y < 0 || rule.Y > out.Height {
				continue
			}
			out.Rules = append(out.Rules, rule)
		}
		sort.SliceStable(out.Rules, func(a, b int) bool { return out.Rules[a].Y < out.Rules[b].Y })
		layout.Pages = append(layout.Pages, out)
		if total >= maxPDFLayoutRuns {
			layout.Truncated = true
			break
		}
	}
	if total == 0 {
		return nil, fmt.Errorf("%w in this PDF (it may be a scan or an image)", ErrUnreadableDocument)
	}
	return layout, nil
}
