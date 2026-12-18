package mail

// LinearBits mail design tokens.
//
// Light is the base: it is what every client renders, including the ones that
// strip <style> (several Gmail surfaces, older Outlook). Dark is layered on
// with prefers-color-scheme for Apple Mail, iOS and Outlook for Mac, and with
// [data-ogsc]/[data-ogsb] for Outlook.com, which rewrites colors itself and
// only listens to those attribute hooks. Every colored element carries a class
// from darkModeCSS so the two palettes can never drift apart element by
// element.
//
// The brand is the Sampled Line (docs/brand/README.md): a dark tile, near-white
// ink, teal-cyan outer bits and a spring-green center bit.
const (
	colorCanvas     = "#eef4f3"
	colorSurface    = "#ffffff"
	colorSurfaceAlt = "#f4f8f7"
	colorBorder     = "#d9e5e2"
	colorText       = "#0a1f1c"
	colorMuted      = "#34504b"
	colorFaint      = "#536d68"
	colorBrand      = "#0b6e64"

	colorTile  = "#061615"
	colorTile2 = "#0b2522"
	colorInk   = "#e5fff9"
	colorTeal  = "#4fd3c4"
	colorGreen = "#3ad07f"
	colorGold  = "#f8d679"

	colorOkBg     = "#e7f7ee"
	colorOkText   = "#11603a"
	colorOkLine   = "#bfe8d0"
	colorWarnBg   = "#fff5d6"
	colorWarnText = "#6b4e00"
	colorWarnLine = "#f1dc9a"
	colorBadBg    = "#fdecea"
	colorBadText  = "#8f2a1b"
	colorBadLine  = "#f3c3bb"

	// The neutral eyebrow chip: brand teal on a mint wash.
	colorChipBg   = "#e3f5f1"
	colorChipLine = "#bfe6de"

	darkCanvas     = "#061615"
	darkSurface    = "#0b2522"
	darkSurfaceAlt = "#10302c"
	darkBorder     = "#1f4a44"
	darkText       = "#e5fff9"
	darkMuted      = "#b9d4ce"
	darkFaint      = "#93b3ac"
	darkBrand      = "#58d1c3"
	darkOkBg       = "#12352a"
	darkOkText     = "#8ce6b6"
	darkWarnBg     = "#3a3112"
	darkWarnText   = "#f8d679"
	darkBadBg      = "#3d1d18"
	darkBadText    = "#ffb4a6"
	darkChipBg     = "#12352f"

	fontStack = `-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif`
	monoStack = `'Space Mono',ui-monospace,SFMono-Regular,Menlo,Consolas,'Liberation Mono',monospace`
)

// responsiveCSS is its own <style> block. Gmail discards a whole block when
// it meets a selector it does not support, so the attribute selectors in
// darkModeCSS must never share a block with the mobile rules.
const responsiveCSS = `
    html,body{margin:0!important;padding:0!important;width:100%!important}
    table{border-spacing:0}
    table,td{mso-table-lspace:0pt!important;mso-table-rspace:0pt!important}
    img{-ms-interpolation-mode:bicubic;border:0;outline:none;text-decoration:none}
    a[x-apple-data-detectors]{color:inherit!important;text-decoration:none!important;font-size:inherit!important;font-family:inherit!important;font-weight:inherit!important;line-height:inherit!important}
    u+#body a{color:inherit;text-decoration:none}
    @media only screen and (max-width:620px){
      .lb-outer{padding:14px 8px 24px!important}
      .lb-content{padding:26px 20px 6px!important}
      .lb-sig{padding:4px 20px 24px!important}
      .lb-title{font-size:24px!important;line-height:1.22!important}
      .lb-lede{font-size:16px!important}
      .lb-dock-cell{padding:0 4px 8px!important}
      .lb-dock-label{display:none!important}
      .lb-col{display:block!important;width:100%!important;padding-left:0!important;padding-right:0!important}
      .lb-stat{font-size:16px!important}
      .lb-btn-table{width:100%!important}
      .lb-btn-link{display:block!important}
      .lb-code{font-size:28px!important;letter-spacing:0.2em!important}
      .lb-meta-key{display:block!important;width:auto!important;padding:10px 16px 2px!important}
      .lb-meta-value{display:block!important;width:auto!important;padding:0 16px 10px!important}
      .lb-digest-meta{display:block!important;width:100%!important}
      .lb-digest-link{display:block!important;width:100%!important;padding-top:10px!important;padding-left:0!important;text-align:left!important}
      .lb-opt-cta{display:block!important;width:100%!important;padding-top:10px!important;padding-left:0!important;text-align:left!important}
      .lb-hide-sm{display:none!important}
    }`

const darkModeCSS = `
    :root{color-scheme:light dark;supported-color-schemes:light dark}
    @media (prefers-color-scheme:dark){
      .lb-canvas{background-color:` + darkCanvas + `!important}
      .lb-card{background-color:` + darkSurface + `!important;border-color:` + darkBorder + `!important}
      .lb-alt{background-color:` + darkSurfaceAlt + `!important;border-color:` + darkBorder + `!important}
      .lb-stat-tile{border-top-color:` + colorTeal + `!important}
      .lb-rule{background-color:` + darkBorder + `!important}
      .lb-h{color:` + darkText + `!important}
      .lb-p{color:` + darkMuted + `!important}
      .lb-f{color:` + darkFaint + `!important}
      .lb-a{color:` + darkBrand + `!important}
      .lb-chip{background-color:` + darkChipBg + `!important;border-color:` + darkBorder + `!important}
      .lb-btn{background-color:` + colorTeal + `!important}
      .lb-btn-t{color:` + colorTile + `!important}
      .lb-ghost{border-color:` + darkBorder + `!important}
      .lb-ok{background-color:` + darkOkBg + `!important;border-color:` + darkBorder + `!important}
      .lb-ok-t{color:` + darkOkText + `!important}
      .lb-warn{background-color:` + darkWarnBg + `!important;border-color:` + darkBorder + `!important}
      .lb-warn-t{color:` + darkWarnText + `!important}
      .lb-bad{background-color:` + darkBadBg + `!important;border-color:` + darkBorder + `!important}
      .lb-bad-t{color:` + darkBadText + `!important}
      .lb-code-inline{background-color:` + darkSurfaceAlt + `!important;border-color:` + darkBorder + `!important;color:` + darkText + `!important}
      .lb-day-off{background-color:` + darkSurfaceAlt + `!important;border-color:` + darkBorder + `!important;color:` + darkFaint + `!important}
    }
    [data-ogsc] .lb-h{color:` + darkText + `!important}
    [data-ogsc] .lb-p{color:` + darkMuted + `!important}
    [data-ogsc] .lb-f{color:` + darkFaint + `!important}
    [data-ogsc] .lb-a{color:` + darkBrand + `!important}
    [data-ogsc] .lb-btn-t{color:` + colorTile + `!important}
    [data-ogsc] .lb-ok-t{color:` + darkOkText + `!important}
    [data-ogsc] .lb-warn-t{color:` + darkWarnText + `!important}
    [data-ogsc] .lb-bad-t{color:` + darkBadText + `!important}
    [data-ogsb] .lb-canvas{background-color:` + darkCanvas + `!important}
    [data-ogsb] .lb-card{background-color:` + darkSurface + `!important}
    [data-ogsb] .lb-alt{background-color:` + darkSurfaceAlt + `!important}
    [data-ogsb] .lb-chip{background-color:` + darkChipBg + `!important}
    [data-ogsb] .lb-btn{background-color:` + colorTeal + `!important}
    [data-ogsb] .lb-ok{background-color:` + darkOkBg + `!important}
    [data-ogsb] .lb-warn{background-color:` + darkWarnBg + `!important}
    [data-ogsb] .lb-bad{background-color:` + darkBadBg + `!important}
    [data-ogsb] .lb-code-inline{background-color:` + darkSurfaceAlt + `!important}
    [data-ogsb] .lb-day-off{background-color:` + darkSurfaceAlt + `!important}`

// Tone colors a callout, an eyebrow or a pill.
type Tone string

const (
	ToneNeutral Tone = ""
	ToneSuccess Tone = "success"
	ToneWarning Tone = "warning"
	ToneDanger  Tone = "danger"
)

type tonePalette struct {
	bg, text, line, boxClass, textClass string
}

func paletteFor(t Tone) tonePalette {
	switch t {
	case ToneSuccess:
		return tonePalette{colorOkBg, colorOkText, colorOkLine, "lb-ok", "lb-ok-t"}
	case ToneWarning:
		return tonePalette{colorWarnBg, colorWarnText, colorWarnLine, "lb-warn", "lb-warn-t"}
	case ToneDanger:
		return tonePalette{colorBadBg, colorBadText, colorBadLine, "lb-bad", "lb-bad-t"}
	default:
		return tonePalette{colorSurfaceAlt, colorBrand, colorBorder, "lb-alt", "lb-a"}
	}
}

// chipPalette is the eyebrow chip: the tone's wash, or the mint brand wash.
func chipPalette(t Tone) tonePalette {
	if t == ToneNeutral {
		return tonePalette{colorChipBg, colorBrand, colorChipLine, "lb-chip", "lb-a"}
	}
	return paletteFor(t)
}

func normalizeTone(raw string) Tone {
	switch Tone(raw) {
	case ToneSuccess, ToneWarning, ToneDanger:
		return Tone(raw)
	default:
		return ToneNeutral
	}
}
