package resumekit

import (
	"encoding/json"
	"errors"
	"math"
	"strings"
	"testing"
)

func styledResumePDF() []byte {
	content := strings.Join([]string{
		"BT /F1 24 Tf 72 720 Td (Jane Doe) Tj ET",
		"0.12 0.31 0.47 rg BT /F2 12 Tf 72 680 Td (EXPERIENCE) Tj ET",
		"q 0.12 0.31 0.47 RG 1 w 72 676 m 540 676 l S Q",
		"0 g 72 600 468 0.8 re f",
		"72 400 2 200 re f",
		"BT /F2 10 Tf 72 660 Td (Built things) Tj ET",
		"BT 3 Tr /F2 10 Tf 72 640 Td (hidden) Tj ET",
	}, "\n")
	return buildTestPDF(map[int]string{
		1: "<< /Type /Catalog /Pages 2 0 R >>",
		2: "<< /Type /Pages /Kids [3 0 R] /Count 1 /MediaBox [0 0 612 792] >>",
		3: "<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>",
		4: "<< /Type /Font /Subtype /Type1 /BaseFont /ABCDEF+TimesNewRomanPS-BoldMT /FontDescriptor 7 0 R >>",
		5: "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
		6: flateObject("", content),
		7: "<< /Type /FontDescriptor /FontName /ABCDEF+TimesNewRomanPS-BoldMT /Flags 262178 >>",
	})
}

func TestExtractPDFLayoutKeepsFontColourPositionAndRules(t *testing.T) {
	layout, err := ExtractPDFLayout(styledResumePDF())
	if err != nil {
		t.Fatal(err)
	}
	if layout.PageCount != 1 || len(layout.Pages) != 1 {
		t.Fatalf("pages = %d/%d", layout.PageCount, len(layout.Pages))
	}
	page := layout.Pages[0]
	if page.Width != 612 || page.Height != 792 {
		t.Fatalf("page box = %vx%v", page.Width, page.Height)
	}
	if len(page.Runs) != 3 {
		t.Fatalf("runs = %+v, want 3 (invisible text left out)", page.Runs)
	}
	name := page.Runs[0]
	if name.Text != "Jane Doe" || name.X != 72 || name.Baseline != 72 || name.Size != 24 {
		t.Fatalf("name run = %+v", name)
	}
	if !name.Bold || !name.Serif || !strings.Contains(name.Font, "TimesNewRoman") {
		t.Fatalf("name font facts = %+v", name)
	}
	heading := page.Runs[1]
	if heading.Color != [3]uint8{31, 79, 120} || heading.Bold {
		t.Fatalf("heading run = %+v", heading)
	}
	if body := page.Runs[2]; body.Color != [3]uint8{0, 0, 0} {
		t.Fatalf("fill colour should reset to black, got %+v", body)
	}
	if len(page.Rules) != 2 {
		t.Fatalf("rules = %+v, want the stroked line and the thin bar (not the tall bar)", page.Rules)
	}
	stroked, bar := page.Rules[0], page.Rules[1]
	if stroked.Y != 116 || stroked.W != 468 || stroked.Thickness != 1 || stroked.Color != [3]uint8{31, 79, 120} {
		t.Fatalf("stroked rule = %+v", stroked)
	}
	if math.Abs(bar.Y-191.6) > 0.01 || math.Abs(bar.Thickness-0.8) > 0.01 || bar.X != 72 {
		t.Fatalf("filled rule = %+v", bar)
	}
}

func TestExtractPDFLayoutLeavesTextExtractionUnchanged(t *testing.T) {
	text, err := extractPDFText(styledResumePDF())
	if err != nil {
		t.Fatal(err)
	}
	for _, want := range []string{"Jane Doe", "EXPERIENCE", "Built things"} {
		if !strings.Contains(text, want) {
			t.Fatalf("text %q lost %q", text, want)
		}
	}
}

func TestExtractPDFLayoutRefusesEncryptedAndForeignFiles(t *testing.T) {
	if _, err := ExtractPDFLayout([]byte("not a pdf")); err == nil {
		t.Fatal("non-PDF accepted")
	}
	if _, err := ExtractPDFLayout([]byte("%PDF-1.7\n1 0 obj << /Encrypt 2 0 R >> endobj")); !errors.Is(err, ErrEncryptedDocument) {
		t.Fatalf("encrypted err = %v", err)
	}
	if _, err := ExtractPDFLayout([]byte("%PDF-1.7\n%%EOF")); err == nil {
		t.Fatal("PDF without text accepted")
	}
}

func TestExtractPDFLayoutReadsCMYKAndICCColour(t *testing.T) {
	content := "0 1 1 0 k BT /F1 10 Tf 72 700 Td (Red) Tj ET\n/CS0 cs 0 0 1 sc BT /F1 10 Tf 72 680 Td (Blue) Tj ET\n/Spot cs 1 sc BT /F1 10 Tf 72 660 Td (Spot) Tj ET"
	pdf := buildTestPDF(map[int]string{
		1: "<< /Type /Catalog /Pages 2 0 R >>",
		2: "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
		3: "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> /ColorSpace << /CS0 [/ICCBased 5 0 R] /Spot [/Separation /Gold /DeviceCMYK 6 0 R] >> >> /Contents 7 0 R >>",
		4: "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
		5: flateObject("/N 3", "icc"),
		6: "<< /FunctionType 2 /Domain [0 1] /C0 [0 0 0 0] /C1 [0 0.2 0.8 0] /N 1 >>",
		7: flateObject("", content),
	})
	layout, err := ExtractPDFLayout(pdf)
	if err != nil {
		t.Fatal(err)
	}
	runs := layout.Pages[0].Runs
	if len(runs) != 3 {
		t.Fatalf("runs = %+v", runs)
	}
	if runs[0].Color != [3]uint8{255, 0, 0} || runs[1].Color != [3]uint8{0, 0, 255} || runs[2].Color != [3]uint8{0, 0, 0} {
		t.Fatalf("colours = %v %v %v", runs[0].Color, runs[1].Color, runs[2].Color)
	}
}

func layoutPDFWith(extraResources string, contents string, objects map[int]string) []byte {
	all := map[int]string{
		1: "<< /Type /Catalog /Pages 2 0 R >>",
		2: "<< /Type /Pages /Kids [3 0 R] /Count 1 /MediaBox [0 0 612 792] >>",
		3: "<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R >> " + extraResources + " >> /Contents " + contents + " >>",
		4: "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
	}
	for k, v := range objects {
		all[k] = v
	}
	return buildTestPDF(all)
}

func runTexts(page PDFLayoutPage) []string {
	var out []string
	for _, run := range page.Runs {
		out = append(out, run.Text)
	}
	return out
}

func TestExtractPDFLayoutRestoresRenderModeWithQ(t *testing.T) {
	content := "q BT 3 Tr /F1 10 Tf 72 700 Td (ocr layer) Tj ET Q\nBT /F1 10 Tf 72 680 Td (Visible) Tj ET\nBT 7 Tr /F1 10 Tf 72 660 Td (clip only) Tj ET"
	layout, err := ExtractPDFLayout(layoutPDFWith("", "5 0 R", map[int]string{5: flateObject("", content)}))
	if err != nil {
		t.Fatal(err)
	}
	if got := strings.Join(runTexts(layout.Pages[0]), "|"); got != "Visible" {
		t.Fatalf("runs = %q, want only the visible text", got)
	}
}

func TestExtractPDFLayoutFormInheritsTheCallersColour(t *testing.T) {
	layout, err := ExtractPDFLayout(layoutPDFWith("/XObject << /Fm1 6 0 R >>", "5 0 R", map[int]string{
		5: flateObject("", "0 0 1 rg /Fm1 Do"),
		6: flateObject("/Type /XObject /Subtype /Form /BBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >>",
			"BT /F1 12 Tf 72 700 Td (Blue heading) Tj ET"),
	}))
	if err != nil {
		t.Fatal(err)
	}
	runs := layout.Pages[0].Runs
	if len(runs) != 1 || runs[0].Color != [3]uint8{0, 0, 255} {
		t.Fatalf("runs = %+v, want the form's text in the caller's blue", runs)
	}
}

func TestExtractPDFLayoutCarriesStateAcrossAPagesContentStreams(t *testing.T) {
	layout, err := ExtractPDFLayout(layoutPDFWith("", "[5 0 R 6 0 R]", map[int]string{
		5: flateObject("", "1 0 0 1 0 -100 cm 1 0 0 rg"),
		6: flateObject("", "BT /F1 10 Tf 72 700 Td (Moved) Tj ET"),
	}))
	if err != nil {
		t.Fatal(err)
	}
	runs := layout.Pages[0].Runs
	if len(runs) != 1 || runs[0].Baseline != 192 || runs[0].Color != [3]uint8{255, 0, 0} {
		t.Fatalf("runs = %+v, want the first stream's transform and colour applied", runs)
	}
}

func TestExtractPDFLayoutDropsNonFiniteNumbers(t *testing.T) {
	content := "BT /F1 +Inf Tf 72 700 Td (Huge) Tj ET\nBT /F1 1e308 Tf 1e308 0 0 1e308 0 0 Tm (Overflow) Tj ET\n1e308 1e308 m 1e309 1e308 l S\nBT /F1 10 Tf 72 680 Td (Fine) Tj ET"
	layout, err := ExtractPDFLayout(layoutPDFWith("", "5 0 R", map[int]string{5: flateObject("", content)}))
	if err != nil {
		t.Fatal(err)
	}
	if got := strings.Join(runTexts(layout.Pages[0]), "|"); got != "Fine" {
		t.Fatalf("runs = %q", got)
	}
	if _, err := json.Marshal(layout); err != nil {
		t.Fatalf("layout must encode: %v", err)
	}
}
