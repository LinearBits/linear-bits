package mail

import (
	"html"
	"html/template"
	"regexp"
	"strings"
)

var (
	inlineBoldRe = regexp.MustCompile(`\*\*([^*\n]+?)\*\*`)
	inlineCodeRe = regexp.MustCompile("`([^`\n]+?)`")
)

// formatRichPlainText escapes plaintext, turns **bold** and `code` into styled
// inline elements, and turns http(s) URLs into links. Escaping always happens
// first, and URLs are never touched by inline formatting.
func formatRichPlainText(text string) string {
	var out strings.Builder
	for len(text) > 0 {
		httpIndex := strings.Index(text, "http://")
		httpsIndex := strings.Index(text, "https://")
		start := httpIndex
		if start < 0 || (httpsIndex >= 0 && httpsIndex < start) {
			start = httpsIndex
		}
		if start < 0 {
			out.WriteString(applyInlineStyle(html.EscapeString(text)))
			break
		}
		out.WriteString(applyInlineStyle(html.EscapeString(text[:start])))
		remaining := text[start:]
		end := len(remaining)
		if i := strings.IndexAny(remaining, " \t\n"); i >= 0 {
			end = i
		}
		url, suffix := splitPlainTextURL(remaining[:end])
		escapedURL := html.EscapeString(url)
		out.WriteString(`<a class="lb-a" href="` + escapedURL + `" style="color:` + colorBrand + `;text-decoration:underline;word-break:break-all">` + escapedURL + `</a>`)
		out.WriteString(applyInlineStyle(html.EscapeString(suffix)))
		text = remaining[end:]
	}
	return out.String()
}

func applyInlineStyle(escaped string) string {
	styled := inlineBoldRe.ReplaceAllString(escaped, `<strong class="lb-h" style="color:`+colorText+`;font-weight:700">$1</strong>`)
	styled = inlineCodeRe.ReplaceAllString(styled, `<code class="lb-code-inline" style="font-family:`+monoStack+`;font-size:13px;background-color:`+colorSurfaceAlt+`;border:1px solid `+colorBorder+`;border-radius:6px;padding:1px 4px;color:`+colorText+`">$1</code>`)
	return styled
}

// difficultyTone maps a problem difficulty label to a semantic badge tone.
func difficultyTone(diff string) Tone {
	switch strings.ToLower(strings.TrimSpace(diff)) {
	case "easy":
		return ToneSuccess
	case "medium":
		return ToneWarning
	case "hard":
		return ToneDanger
	default:
		return ToneNeutral
	}
}

// featureShowcaseCard renders a dark-tile signature feature preview card used
// by feature spotlight emails to make one capability feel tactile and immediate.
func featureShowcaseCard(eyebrowText, title, body, meta, ctaText, ctaURL string) template.HTML {
	if strings.TrimSpace(title) == "" && strings.TrimSpace(body) == "" {
		return ""
	}
	var b strings.Builder
	b.WriteString(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:12px 0 22px">`)
	b.WriteString(`<tr><td bgcolor="` + colorTile2 + `" style="background-color:` + colorTile2 + `;border:1px solid ` + darkBorder + `;border-top:3px solid ` + colorTeal + `;border-radius:16px;padding:22px 24px">`)
	if e := strings.TrimSpace(eyebrowText); e != "" {
		b.WriteString(`<p style="margin:0 0 8px;color:` + colorTeal + `;font-family:` + monoStack + `;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;line-height:1.4">` + html.EscapeString(e) + `</p>`)
	}
	if t := strings.TrimSpace(title); t != "" {
		b.WriteString(`<p style="margin:0 0 8px;color:` + colorInk + `;font-size:20px;font-weight:800;letter-spacing:-0.02em;line-height:1.28">` + html.EscapeString(t) + `</p>`)
	}
	if d := strings.TrimSpace(body); d != "" {
		b.WriteString(`<p style="margin:0 0 14px;color:` + darkMuted + `;font-size:14px;line-height:1.6">` + html.EscapeString(d) + `</p>`)
	}
	if m := strings.TrimSpace(meta); m != "" {
		b.WriteString(`<p style="margin:0 0 14px;color:` + colorGold + `;font-family:` + monoStack + `;font-size:12px;font-weight:700;line-height:1.4">` + html.EscapeString(m) + `</p>`)
	}
	if safe := strings.TrimSpace(ctaURL); isHTTPURL(safe) {
		label := strings.TrimSpace(ctaText)
		if label == "" {
			label = "Open in LinearBits"
		}
		b.WriteString(`<p style="margin:0"><a href="` + html.EscapeString(safe) + `" target="_blank" rel="noopener" style="color:` + colorGreen + `;font-size:14px;font-weight:800;text-decoration:none">` + html.EscapeString(label) + `&nbsp;&rarr;</a></p>`)
	}
	b.WriteString(`</td></tr></table>`)
	return template.HTML(b.String())
}

// codePromptCard renders an interactive-style coding challenge prompt box with
// difficulty, complexity targets, and a dark monospace Example Input/Output block.
func codePromptCard(title, difficulty, timeTarget, spaceTarget, summary, exampleIn, exampleOut string) template.HTML {
	if strings.TrimSpace(title) == "" {
		return ""
	}
	var b strings.Builder
	b.WriteString(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:12px 0 22px">`)
	b.WriteString(`<tr><td class="lb-alt" bgcolor="` + colorSurfaceAlt + `" style="background-color:` + colorSurfaceAlt + `;border:1px solid ` + colorBorder + `;border-radius:16px;padding:20px 22px">`)
	b.WriteString(`<p style="margin:0 0 10px;line-height:1.4">`)
	if d := strings.TrimSpace(difficulty); d != "" {
		b.WriteString(pill(html.EscapeString(d), difficultyTone(d)))
	}
	if tt := strings.TrimSpace(timeTarget); tt != "" {
		b.WriteString(`&nbsp;&nbsp;<span class="lb-chip lb-a" style="display:inline-block;background-color:` + colorChipBg + `;border:1px solid ` + colorChipLine + `;border-radius:999px;padding:4px 10px;color:` + colorBrand + `;font-family:` + monoStack + `;font-size:11px;font-weight:700;line-height:1.3">Time ` + html.EscapeString(tt) + `</span>`)
	}
	if st := strings.TrimSpace(spaceTarget); st != "" {
		b.WriteString(`&nbsp;&nbsp;<span class="lb-chip lb-a" style="display:inline-block;background-color:` + colorChipBg + `;border:1px solid ` + colorChipLine + `;border-radius:999px;padding:4px 10px;color:` + colorBrand + `;font-family:` + monoStack + `;font-size:11px;font-weight:700;line-height:1.3">Space ` + html.EscapeString(st) + `</span>`)
	}
	b.WriteString(`</p>`)
	b.WriteString(`<p class="lb-h" style="margin:0 0 8px;color:` + colorText + `;font-size:19px;font-weight:800;letter-spacing:-0.02em;line-height:1.3">` + html.EscapeString(title) + `</p>`)
	if s := strings.TrimSpace(summary); s != "" {
		b.WriteString(`<p class="lb-p" style="margin:0 0 14px;color:` + colorMuted + `;font-size:14px;line-height:1.6">` + formatRichPlainText(s) + `</p>`)
	}
	if strings.TrimSpace(exampleIn) != "" || strings.TrimSpace(exampleOut) != "" {
		b.WriteString(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%"><tr><td bgcolor="` + colorTile + `" style="background-color:` + colorTile + `;border:1px solid ` + darkBorder + `;border-radius:12px;padding:14px 16px">`)
		b.WriteString(textSkip(`<p style="margin:0 0 8px;font-size:10px;line-height:1"><span style="color:#ff9b85">&#9679;</span>&nbsp;<span style="color:` + colorGold + `">&#9679;</span>&nbsp;<span style="color:` + colorGreen + `">&#9679;</span></p>`))
		if in := strings.TrimSpace(exampleIn); in != "" {
			b.WriteString(`<p style="margin:0 0 4px;color:` + darkFaint + `;font-family:` + monoStack + `;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase">Input</p>`)
			b.WriteString(`<p style="margin:0 0 10px;color:` + colorInk + `;font-family:` + monoStack + `;font-size:13px;line-height:1.5;word-break:break-word">` + html.EscapeString(in) + `</p>`)
		}
		if out := strings.TrimSpace(exampleOut); out != "" {
			b.WriteString(`<p style="margin:0 0 4px;color:` + darkFaint + `;font-family:` + monoStack + `;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase">Output</p>`)
			b.WriteString(`<p style="margin:0;color:` + colorGreen + `;font-family:` + monoStack + `;font-size:13px;font-weight:700;line-height:1.5;word-break:break-word">` + html.EscapeString(out) + `</p>`)
		}
		b.WriteString(`</td></tr></table>`)
	}
	b.WriteString(`</td></tr></table>`)
	return template.HTML(b.String())
}

// ActivityDay is one day cell in a 7-day momentum strip.
type ActivityDay struct {
	Label  string // e.g. "Mon"
	Active bool
}

// activityWeekStrip renders a 7-day visual momentum bar (Mon–Sun) built with
// pure email-safe table cells.
func activityWeekStrip(days []ActivityDay) template.HTML {
	if len(days) == 0 {
		return ""
	}
	var b strings.Builder
	var activeLabels []string
	for _, d := range days {
		if d.Active && strings.TrimSpace(d.Label) != "" {
			activeLabels = append(activeLabels, d.Label)
		}
	}
	b.WriteString(sectionLabel("Your 7-day rhythm"))
	if len(activeLabels) > 0 {
		b.WriteString(textOnly("Active days: " + strings.Join(activeLabels, ", ")))
	}
	b.WriteString(textSkip(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:0 0 20px"><tr>`))
	for i, d := range days {
		if i > 0 {
			b.WriteString(textSkip(`<td width="6" style="width:6px;font-size:0;line-height:0">&nbsp;</td>`))
		}
		if d.Active {
			b.WriteString(textSkip(`<td align="center" bgcolor="` + colorTile2 + `" style="background-color:` + colorTile2 + `;border:1px solid ` + colorGreen + `;border-radius:12px;padding:10px 4px;text-align:center">` +
				`<p style="margin:0 0 4px;color:` + colorGreen + `;font-size:14px;font-weight:800;line-height:1">&#10003;</p>` +
				`<p style="margin:0;color:` + colorInk + `;font-family:` + monoStack + `;font-size:10px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;line-height:1.2">` + html.EscapeString(d.Label) + `</p>` +
				`</td>`))
		} else {
			b.WriteString(textSkip(`<td class="lb-day-off" align="center" bgcolor="` + colorSurfaceAlt + `" style="background-color:` + colorSurfaceAlt + `;border:1px solid ` + colorBorder + `;border-radius:12px;padding:10px 4px;text-align:center">` +
				`<p class="lb-f" style="margin:0 0 4px;color:` + colorBorder + `;font-size:14px;font-weight:700;line-height:1">&middot;</p>` +
				`<p class="lb-f" style="margin:0;color:` + colorFaint + `;font-family:` + monoStack + `;font-size:10px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;line-height:1.2">` + html.EscapeString(d.Label) + `</p>` +
				`</td>`))
		}
	}
	b.WriteString(textSkip(`</tr></table>`))
	return template.HTML(b.String())
}

// QuickOption is one clickable card in a comeback spark or prep playbook email.
type QuickOption struct {
	Tag        string // e.g. "2 min", "Stage 1 · 15 min"
	Title      string
	Body       string
	ActionText string
	ActionURL  string
}

func quickOptionList(heading string, items []QuickOption) template.HTML {
	if len(items) == 0 {
		return ""
	}
	var b strings.Builder
	if h := strings.TrimSpace(heading); h != "" {
		b.WriteString(sectionLabel(html.EscapeString(h)))
	}
	for _, it := range items {
		if strings.TrimSpace(it.Title) == "" {
			continue
		}
		b.WriteString(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:0 0 12px"><tr>`)
		b.WriteString(`<td class="lb-alt" bgcolor="` + colorSurfaceAlt + `" style="background-color:` + colorSurfaceAlt + `;border:1px solid ` + colorBorder + `;border-left:4px solid ` + colorTeal + `;border-radius:14px;padding:16px 18px">`)
		b.WriteString(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%"><tr>`)
		b.WriteString(`<td class="lb-digest-meta" valign="top">`)
		if tag := strings.TrimSpace(it.Tag); tag != "" {
			b.WriteString(`<p style="margin:0 0 6px;line-height:1">` + pill(html.EscapeString(tag), ToneNeutral) + `</p>`)
		}
		b.WriteString(`<p class="lb-h" style="margin:0 0 4px;color:` + colorText + `;font-size:16px;font-weight:800;letter-spacing:-0.015em;line-height:1.3">` + html.EscapeString(it.Title) + `</p>`)
		if body := strings.TrimSpace(it.Body); body != "" {
			b.WriteString(`<p class="lb-p" style="margin:0;color:` + colorMuted + `;font-size:14px;line-height:1.55">` + formatRichPlainText(body) + `</p>`)
		}
		b.WriteString(`</td>`)
		if safe := strings.TrimSpace(it.ActionURL); isHTTPURL(safe) {
			label := strings.TrimSpace(it.ActionText)
			if label == "" {
				label = "Start"
			}
			b.WriteString(`<td class="lb-opt-cta" align="right" valign="middle" style="padding-left:14px;white-space:nowrap">` +
				`<a class="lb-a" href="` + html.EscapeString(safe) + `" target="_blank" rel="noopener" style="color:` + colorBrand + `;font-size:13px;font-weight:800;text-decoration:none">` + html.EscapeString(label) + `&nbsp;&rarr;</a></td>`)
		}
		b.WriteString(`</tr></table></td></tr></table>`)
	}
	return template.HTML(b.String())
}

// milestoneBanner renders a high-impact dark/gold celebration badge card.
func milestoneBanner(badgeLabel, metric, caption string) template.HTML {
	if strings.TrimSpace(metric) == "" && strings.TrimSpace(badgeLabel) == "" {
		return ""
	}
	var b strings.Builder
	b.WriteString(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:12px 0 22px">`)
	b.WriteString(`<tr><td align="center" bgcolor="` + colorTile2 + `" style="background-color:` + colorTile2 + `;border:1px solid ` + darkBorder + `;border-top:4px solid ` + colorGold + `;border-radius:18px;padding:24px 20px;text-align:center">`)
	if bl := strings.TrimSpace(badgeLabel); bl != "" {
		b.WriteString(`<p style="margin:0 0 8px;color:` + colorGold + `;font-family:` + monoStack + `;font-size:11px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;line-height:1.4">` + html.EscapeString(bl) + `</p>`)
	}
	if m := strings.TrimSpace(metric); m != "" {
		b.WriteString(`<p style="margin:0 0 8px;color:` + colorInk + `;font-size:32px;font-weight:800;letter-spacing:-0.03em;line-height:1.15">` + html.EscapeString(m) + `</p>`)
	}
	if c := strings.TrimSpace(caption); c != "" {
		b.WriteString(`<p style="margin:0;color:` + darkMuted + `;font-size:14px;line-height:1.55">` + html.EscapeString(c) + `</p>`)
	}
	b.WriteString(`</td></tr></table>`)
	return template.HTML(b.String())
}

// LaunchFeature is one highlighted capability card in a product launch email.
type LaunchFeature struct {
	Badge     string
	Title     string
	Body      string
	ActionURL string
	Action    string
}

func launchFeatureCards(items []LaunchFeature) template.HTML {
	if len(items) == 0 {
		return ""
	}
	var b strings.Builder
	for _, f := range items {
		if strings.TrimSpace(f.Title) == "" {
			continue
		}
		b.WriteString(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:0 0 14px"><tr>`)
		b.WriteString(`<td class="lb-alt" bgcolor="` + colorSurfaceAlt + `" style="background-color:` + colorSurfaceAlt + `;border:1px solid ` + colorBorder + `;border-radius:16px;padding:18px 20px">`)
		if badge := strings.TrimSpace(f.Badge); badge != "" {
			b.WriteString(`<p style="margin:0 0 8px;line-height:1">` + pill(html.EscapeString(badge), ToneSuccess) + `</p>`)
		}
		b.WriteString(`<p class="lb-h" style="margin:0 0 6px;color:` + colorText + `;font-size:17px;font-weight:800;letter-spacing:-0.015em;line-height:1.3">` + html.EscapeString(f.Title) + `</p>`)
		if body := strings.TrimSpace(f.Body); body != "" {
			b.WriteString(`<p class="lb-p" style="margin:0 0 12px;color:` + colorMuted + `;font-size:14px;line-height:1.6">` + formatRichPlainText(body) + `</p>`)
		}
		if safe := strings.TrimSpace(f.ActionURL); isHTTPURL(safe) {
			label := strings.TrimSpace(f.Action)
			if label == "" {
				label = "Try it now"
			}
			b.WriteString(`<p style="margin:0"><a class="lb-a" href="` + html.EscapeString(safe) + `" target="_blank" rel="noopener" style="color:` + colorBrand + `;font-size:14px;font-weight:800;text-decoration:none">` + html.EscapeString(label) + `&nbsp;&rarr;</a></p>`)
		}
		b.WriteString(`</td></tr></table>`)
	}
	return template.HTML(b.String())
}
