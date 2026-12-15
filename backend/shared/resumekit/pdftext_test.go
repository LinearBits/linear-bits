package resumekit

import (
	"bytes"
	"compress/zlib"
	"fmt"
	"sort"
	"strings"
	"testing"
	"time"
)

func flateObject(dict, data string) string {
	var buf bytes.Buffer
	zw := zlib.NewWriter(&buf)
	_, _ = zw.Write([]byte(data))
	_ = zw.Close()
	return fmt.Sprintf("<< %s /Filter /FlateDecode /Length %d >>\nstream\n%s\nendstream", dict, buf.Len(), buf.String())
}

func buildTestPDF(objects map[int]string) []byte {
	nums := make([]int, 0, len(objects))
	for n := range objects {
		nums = append(nums, n)
	}
	sort.Ints(nums)
	var b bytes.Buffer
	b.WriteString("%PDF-1.7\n%\xe2\xe3\xcf\xd3\n")
	for _, n := range nums {
		fmt.Fprintf(&b, "%d 0 obj\n%s\nendobj\n", n, objects[n])
	}
	b.WriteString("trailer\n<< /Root 1 0 R >>\n%%EOF\n")
	return b.Bytes()
}

const testToUnicodeCMap = `/CIDInit /ProcSet findresource begin
12 dict begin
begincmap
/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def
/CMapName /Adobe-Identity-UCS def
1 begincodespacerange
<0000> <FFFF>
endcodespacerange
1 beginbfchar
<0003> <0020>
endbfchar
2 beginbfrange
<0041> <005A> <0041>
<0061> <007A> <0061>
endbfrange
endcmap
CMapName currentdict /CMap defineresource pop
end
end`

// A LibreOffice-style résumé: a simple font for the name, a subset Type0 font
// with a ToUnicode map for the body, and an embedded font program whose bytes
// are full of parentheses and table names. The old reader returned those.
func resumeLikePDFObjects() map[int]string {
	content := strings.Join([]string{
		"BT /F1 18 Tf 72 720 Td (Jane Doe) Tj ET",
		// Kerning nudges (-30, -20) are not word gaps; -350 is.
		"BT /F2 11 Tf 1 0 0 1 72 700 Tm [<0047006F> -30 <0003> <00440065> -20 <0076>] TJ ET",
		"BT /F2 11 Tf 1 0 0 1 72 686 Tm [<0047006F> -350 <004400650076>] TJ ET",
	}, "\n")
	return map[int]string{
		1:  "<< /Type /Catalog /Pages 2 0 R >>",
		2:  "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
		3:  "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> /Contents 4 0 R >>",
		4:  flateObject("", content),
		5:  "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
		6:  "<< /Type /Font /Subtype /Type0 /BaseFont /AAAAAA+LiberationSans /Encoding /Identity-H /DescendantFonts [7 0 R] /ToUnicode 8 0 R >>",
		7:  "<< /Type /Font /Subtype /CIDFontType2 /BaseFont /AAAAAA+LiberationSans /DW 600 /W [3 [278]] /FontDescriptor 9 0 R >>",
		8:  flateObject("", testToUnicodeCMap),
		9:  "<< /Type /FontDescriptor /FontName /AAAAAA+LiberationSans /FontFile2 10 0 R >>",
		10: flateObject("/Length1 64", "\x00\x01\x00\x00hhea$hmtx^(loca)(maxp) BT (name#=post) Tj ET (LiberationSans-Bold) (Version 2.1.5)"),
	}
}

func TestExtractPDFTextReadsOnlyPageContent(t *testing.T) {
	text, err := ExtractFallbackText("resume.pdf", buildTestPDF(resumeLikePDFObjects()))
	if err != nil {
		t.Fatalf("ExtractFallbackText: %v", err)
	}
	if want := "Jane Doe\nGo Dev\nGo Dev"; text != want {
		t.Fatalf("text = %q, want %q", text, want)
	}
	for _, junk := range []string{"Adobe", "UCS", "hhea", "Liberation", "post"} {
		if strings.Contains(text, junk) {
			t.Fatalf("text leaked %q from a non-content stream: %q", junk, text)
		}
	}
}

func TestExtractPDFTextReadsCompressedObjectStreams(t *testing.T) {
	objects := resumeLikePDFObjects()
	// Pack the font dictionaries into an /ObjStm, as PDF 1.5+ writers do.
	packed := []int{5, 6, 7}
	var header, body strings.Builder
	for _, n := range packed {
		fmt.Fprintf(&header, "%d %d ", n, body.Len())
		body.WriteString(objects[n])
		body.WriteString("\n")
		delete(objects, n)
	}
	first := header.Len()
	objects[11] = flateObject(fmt.Sprintf("/Type /ObjStm /N %d /First %d", len(packed), first), header.String()+body.String())
	text, err := ExtractFallbackText("resume.pdf", buildTestPDF(objects))
	if err != nil {
		t.Fatalf("ExtractFallbackText: %v", err)
	}
	if want := "Jane Doe\nGo Dev\nGo Dev"; text != want {
		t.Fatalf("text = %q, want %q", text, want)
	}
}

func TestExtractPDFTextDecodesSimpleFontDifferences(t *testing.T) {
	objects := map[int]string{
		1: "<< /Type /Catalog /Pages 2 0 R >>",
		2: "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
		3: "<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
		4: flateObject("", `BT /F1 12 Tf 72 720 Td (Corporate \001nance \002 caf\351 \223on-call\224) Tj ET`),
		5: "<< /Type /Font /Subtype /Type1 /BaseFont /Times-Roman /Encoding << /Type /Encoding /BaseEncoding /WinAnsiEncoding /Differences [1 /fi /bullet] >> >>",
	}
	text, err := ExtractFallbackText("resume.pdf", buildTestPDF(objects))
	if err != nil {
		t.Fatalf("ExtractFallbackText: %v", err)
	}
	if want := "Corporate finance • café “on-call”"; text != want {
		t.Fatalf("text = %q, want %q", text, want)
	}
}

func TestExtractFallbackTextRefusesFontNoise(t *testing.T) {
	// No page tree and no text operators: only font programs and a CMap.
	objects := resumeLikePDFObjects()
	for _, n := range []int{1, 2, 3, 4} {
		delete(objects, n)
	}
	if text, err := ExtractFallbackText("resume.pdf", buildTestPDF(objects)); err == nil {
		t.Fatalf("expected an error for a PDF with no page text, got %q", text)
	}
}

func TestLooksLikeReadableText(t *testing.T) {
	readable := []string{
		"Jordan Rivera\nSenior Software Engineer\njordan@example.com | (512) 555-0142\nBuilt gRPC services in Go and Python.",
		"Go, Python, AWS",
		"张伟 高级软件工程师 负责分布式系统 设计和开发 精通 Go 和 Python 语言 领导团队 完成支付平台迁移",
	}
	for _, s := range readable {
		if !looksLikeReadableText(s) {
			t.Errorf("rejected readable text %q", s)
		}
	}
	noise := []string{
		`@6hhea$hmtx^@loca11fmaxpJ4 name#=post prepl2RT/MT>NC%zo2_<Ih&{ @&&LiberationSans-BoldVersion 2.1.5Liberation Sans BoldAscender`,
		`='U'*U&=%U%*U#""*U+=*UP/@Po@5/_/_o ='==U=UoU/A @@(F<&` + "``" + `FF@&@ & F5&&o&O@F_6FvP&uP&tP&sP& ,F@S"F@SFkR{RRQOPOO '&%$#"!, ` + "`" + `E% Fa#E#aH-, EhD-,E#F` + "`" + ` a F` + "`" + `&#HH-,E#F#a`,
		"",
	}
	for _, s := range noise {
		if looksLikeReadableText(s) {
			t.Errorf("accepted noise %q", s)
		}
	}
}

func TestExtractPDFTextHandlesOverflowStreamLengthAndLargeCIDRange(t *testing.T) {
	objects := map[int]string{
		1: "<< /Type /Catalog /Pages 2 0 R >>",
		2: "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
		3: "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> /Contents 4 0 R >>",
		4: "<< /Length 1e30 >>\nstream\nBT /F1 12 Tf 72 720 Td (Jane Doe) Tj /F2 12 Tf 72 700 Td <0047006F> Tj ET\nendstream",
		5: "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
		6: "<< /Type /Font /Subtype /Type0 /BaseFont /AAAAAA+Test /Encoding /Identity-H /DescendantFonts [7 0 R] /ToUnicode 8 0 R >>",
		7: "<< /Type /Font /Subtype /CIDFontType2 /BaseFont /AAAAAA+Test /DW 600 /W [1e20 1e20 500] >>",
		8: flateObject("", testToUnicodeCMap),
	}
	text, err := ExtractFallbackText("resume.pdf", buildTestPDF(objects))
	if err != nil {
		t.Fatalf("ExtractFallbackText: %v", err)
	}
	if want := "Jane Doe\nGo"; text != want {
		t.Fatalf("text = %q, want %q", text, want)
	}
}

// Forms that draw forms fan out: a few hundred compressed bytes of "/X Do"
// three levels deep asked the reader for billions of content runs. The work
// budget stops it long before that, and the text shown first survives.
func TestExtractPDFTextBoundsNestedFormFanout(t *testing.T) {
	const n = 2000 // n³ form runs unbounded
	objs := map[int]string{
		1: "<< /Type /Catalog /Pages 2 0 R >>",
		2: "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
		3: "<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 9 0 R >> /XObject << /X0 5 0 R /X1 6 0 R /X2 7 0 R >> >> /Contents 4 0 R >>",
		4: flateObject("", "BT /F1 12 Tf 72 700 Td (Jane Doe senior engineer) Tj ET\n"+strings.Repeat("/X0 Do\n", n)),
		5: flateObject("/Type /XObject /Subtype /Form", strings.Repeat("/X1 Do\n", n)),
		6: flateObject("/Type /XObject /Subtype /Form", strings.Repeat("/X2 Do\n", n)),
		7: flateObject("/Type /XObject /Subtype /Form", "BT ET"),
		9: "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
	}
	done := make(chan string, 1)
	go func() {
		text, _ := extractPDFText(buildTestPDF(objs))
		done <- text
	}()
	select {
	case text := <-done:
		if !strings.Contains(text, "Jane Doe") {
			t.Fatalf("text = %q, want the page text read before the forms", text)
		}
	case <-time.After(30 * time.Second):
		t.Fatal("nested form XObjects were not bounded")
	}
}

// A ToUnicode CMap repeating one full 64K range is a few bytes compressed but
// was expanded code by code for every repeat.
func TestParseToUnicodeCMapBoundsRepeatedRanges(t *testing.T) {
	cmap := "begincmap 1 begincodespacerange <0000> <FFFF> endcodespacerange 200000 beginbfrange\n" +
		strings.Repeat("<0000> <FFFF> <0041>\n", 200_000) + "endbfrange endcmap"
	f := &pdfFile{work: maxPDFWork}
	done := make(chan *pdfCMap, 1)
	go func() { done <- parseToUnicodeCMap([]byte(cmap), f) }()
	select {
	case cm := <-done:
		if cm == nil || cm.codes["\x00\x41"] == "" {
			t.Fatal("the first ranges should still be read")
		}
	case <-time.After(30 * time.Second):
		t.Fatal("repeated CMap ranges were not bounded")
	}
}

func TestASCII85StreamDecodesZeroRunShapedCompressedBytes(t *testing.T) {
	// Six 'z' shorthands encode 24 zero bytes while len(trimmed)*5/4+8 would only fit 15.
	objects := map[int]string{
		1: "<< /Type /Catalog /Pages 2 0 R >>",
		2: "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
		3: "<< /Type /Page /Parent 2 0 R /Contents 4 0 R >>",
		4: "<< /Filter /ASCII85Decode >>\nstream\n<~zzzzzz~>\nendstream",
	}
	f := parsePDFFile(buildTestPDF(objects))
	got := f.decode(f.objects[4])
	if len(got) != 24 {
		t.Fatalf("decoded length = %d, want 24", len(got))
	}
}

func TestPDFDecodeCapsFilterChainAndSkipsOnlyOversizedStream(t *testing.T) {
	t.Run("filter chain exceeding cap is rejected", func(t *testing.T) {
		objects := map[int]string{
			1: "<< /Filter [/ASCIIHexDecode /ASCIIHexDecode /ASCIIHexDecode /ASCIIHexDecode /ASCIIHexDecode] >>\nstream\n3431>\nendstream",
		}
		f := parsePDFFile(buildTestPDF(objects))
		if got := f.decode(f.objects[1]); got != nil {
			t.Fatalf("expected filter chain of length 5 to be rejected, got %q", got)
		}
	})

	t.Run("ASCII85 overflow skips that stream before allocation and keeps the budget", func(t *testing.T) {
		objects := map[int]string{
			1: "<< /Filter /ASCII85Decode >>\nstream\n<~" + strings.Repeat("z", 100) + "~> \nendstream",
			2: "<< /Filter /ASCIIHexDecode >>\nstream\n4142>\nendstream",
		}
		f := parsePDFFile(buildTestPDF(objects))
		f.budget = 64
		if got := f.decode(f.objects[1]); got != nil {
			t.Fatalf("expected ASCII85 overflow to fail, got %d bytes", len(got))
		}
		if f.budget != 64 {
			t.Fatalf("budget = %d, want 64 kept after ASCII85 overflow", f.budget)
		}
		if got := string(f.decode(f.objects[2])); got != "AB" {
			t.Fatalf("later stream = %q, want AB", got)
		}
	})

	t.Run("ASCII85 without z runs fits a budget smaller than 4x its length", func(t *testing.T) {
		// 40 chars of "!!!!!" groups decode to 32 zero bytes; the old precheck
		// (len > budget/4) refused it under a 40-byte budget.
		objects := map[int]string{
			1: "<< /Filter /ASCII85Decode >>\nstream\n<~" + strings.Repeat("!!!!!", 8) + "~>\nendstream",
		}
		f := parsePDFFile(buildTestPDF(objects))
		f.budget = 40
		if got := f.decode(f.objects[1]); len(got) != 32 {
			t.Fatalf("decoded length = %d, want 32", len(got))
		}
		if f.budget != 8 {
			t.Fatalf("budget = %d, want 8", f.budget)
		}
	})

	t.Run("ASCIIHex overflow skips that stream and valid hex decodes", func(t *testing.T) {
		objects := map[int]string{
			1: "<< /Filter /ASCIIHexDecode >>\nstream\n41 42 43>\nendstream",
			2: "<< /Filter /ASCIIHexDecode >>\nstream\n" + strings.Repeat("41", 40) + ">\nendstream",
			3: "<< /Filter /ASCIIHexDecode >>\nstream\n44>\nendstream",
		}
		f := parsePDFFile(buildTestPDF(objects))
		f.budget = 16
		if got := string(f.decode(f.objects[1])); got != "ABC" {
			t.Fatalf("valid ASCIIHex = %q, want ABC", got)
		}
		if got := f.decode(f.objects[2]); got != nil {
			t.Fatalf("expected ASCIIHex overflow to fail, got %d bytes", len(got))
		}
		if f.budget != 13 {
			t.Fatalf("budget = %d, want 13 kept after ASCIIHex overflow", f.budget)
		}
		if got := string(f.decode(f.objects[3])); got != "D" {
			t.Fatalf("later stream = %q, want D", got)
		}
	})

	t.Run("Flate overflow skips that stream and charges the work budget", func(t *testing.T) {
		objects := map[int]string{
			1: flateObject("", strings.Repeat("A", 128)),
			2: flateObject("", "ok"),
		}
		f := parsePDFFile(buildTestPDF(objects))
		f.budget = 32
		work := f.work
		if got := f.decode(f.objects[1]); got != nil {
			t.Fatalf("expected Flate overflow to fail, got %d bytes", len(got))
		}
		if f.budget != 32 {
			t.Fatalf("budget = %d, want 32 kept after Flate overflow", f.budget)
		}
		if f.work != work-33 {
			t.Fatalf("work = %d, want %d", f.work, work-33)
		}
		if got := string(f.decode(f.objects[2])); got != "ok" {
			t.Fatalf("later flate stream = %q, want ok", got)
		}
	})

	t.Run("intermediate chain output is charged to the work budget", func(t *testing.T) {
		var buf bytes.Buffer
		zw := zlib.NewWriter(&buf)
		_, _ = zw.Write([]byte(strings.Repeat(" ", 1000) + "4142>"))
		_ = zw.Close()
		objects := map[int]string{
			1: fmt.Sprintf("<< /Filter [/FlateDecode /ASCIIHexDecode] /Length %d >>\nstream\n%s\nendstream", buf.Len(), buf.String()),
		}
		f := parsePDFFile(buildTestPDF(objects))
		work := f.work
		if got := string(f.decode(f.objects[1])); got != "AB" {
			t.Fatalf("decoded %q, want AB", got)
		}
		if f.work != work-1005 {
			t.Fatalf("work = %d, want %d", f.work, work-1005)
		}
	})

	t.Run("exhausted work budget stops further decoding", func(t *testing.T) {
		objects := map[int]string{1: flateObject("", "ok")}
		f := parsePDFFile(buildTestPDF(objects))
		f.work = 0
		if got := f.decode(f.objects[1]); got != nil {
			t.Fatalf("decoded %q with no work budget left", got)
		}
	})
}
