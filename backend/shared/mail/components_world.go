package mail

import (
	"html"
	"html/template"
	"strconv"
	"strings"
)

// LinearBits-native visual components: handcrafted Memory Room diorama plates,
// Memory Language v3.1 Human Inference blocks, Pattern Similarity kinship maps,
// Big O City character cards & rosters, and frame-by-frame animation strips.

// sceneIllustration renders a full-width, rounded handcrafted miniature diorama
// or Memory Language illustration plate with an optional caption bar and click-through link.
func sceneIllustration(sceneKey, caption, linkURL, linkText string) template.HTML {
	key := validScene(sceneKey)
	if key == "" {
		return ""
	}
	src := html.EscapeString(sceneURL(key))
	alt := html.EscapeString(sceneAlt[key])
	safeLink := strings.TrimSpace(linkURL)
	hasLink := isHTTPURL(safeLink)
	var b strings.Builder
	b.WriteString(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:10px 0 22px">`)
	b.WriteString(`<tr><td class="lb-alt" bgcolor="` + colorSurfaceAlt + `" style="background-color:` + colorSurfaceAlt + `;border:1px solid ` + colorBorder + `;border-radius:16px;overflow:hidden">`)
	b.WriteString(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%">`)
	b.WriteString(`<tr><td bgcolor="` + colorTile + `" style="background-color:` + colorTile + `;font-size:0;line-height:0">`)
	img := `<img src="` + src + `" width="` + strconv.Itoa(sceneWidth) + `" height="` + strconv.Itoa(sceneHeight) + `" alt="` + alt + `" style="display:block;width:100%;max-width:` + strconv.Itoa(sceneWidth) + `px;height:auto;border:0;border-radius:15px 15px 0 0;color:` + colorInk + `;font-family:` + fontStack + `;font-size:12px;line-height:1.4;background-color:` + colorTile + `">`
	if hasLink {
		b.WriteString(`<a href="` + html.EscapeString(safeLink) + `" target="_blank" rel="noopener" style="display:block;text-decoration:none">` + img + `</a>`)
	} else {
		b.WriteString(img)
	}
	b.WriteString(`</td></tr>`)
	if capText := strings.TrimSpace(caption); capText != "" || hasLink {
		b.WriteString(`<tr><td style="padding:12px 16px">`)
		b.WriteString(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%"><tr>`)
		if capText != "" {
			b.WriteString(`<td class="lb-digest-meta lb-f" valign="middle" style="color:` + colorFaint + `;font-size:12px;line-height:1.5">` + formatRichPlainText(capText) + `</td>`)
		}
		if hasLink {
			label := strings.TrimSpace(linkText)
			if label == "" {
				label = "Open scene"
			}
			b.WriteString(`<td class="lb-opt-cta" align="right" valign="middle" style="padding-left:12px;white-space:nowrap">` +
				`<a class="lb-a" href="` + html.EscapeString(safeLink) + `" target="_blank" rel="noopener" style="color:` + colorBrand + `;font-size:12px;font-weight:800;text-decoration:none">` + html.EscapeString(label) + `&nbsp;&rarr;</a></td>`)
		}
		b.WriteString(`</tr></table></td></tr>`)
	}
	b.WriteString(`</table></td></tr></table>`)
	return template.HTML(b.String())
}

// CausalInference holds the 4-beat Linear Memory Language v3.1 Human Inference
// sequence: Visual Paradox -> Constraint Question -> Invariant Rule -> Code Mapping.
type CausalInference struct {
	Paradox     string
	Question    string
	Invariant   string
	CodeMapping string
}

func causalInferenceCard(ci CausalInference) template.HTML {
	if strings.TrimSpace(ci.Paradox) == "" && strings.TrimSpace(ci.Invariant) == "" {
		return ""
	}
	beats := []struct {
		tag, body string
		accent    string
	}{
		{"1 · Visual Paradox", ci.Paradox, colorGold},
		{"2 · Constraint Question", ci.Question, colorTeal},
		{"3 · Invariant Rule", ci.Invariant, colorGreen},
		{"4 · Code Mapping", ci.CodeMapping, colorTeal},
	}
	var b strings.Builder
	b.WriteString(sectionLabel("Memory Language · Human Inference"))
	b.WriteString(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:0 0 22px">`)
	b.WriteString(`<tr><td bgcolor="` + colorTile2 + `" style="background-color:` + colorTile2 + `;border:1px solid ` + darkBorder + `;border-radius:16px;padding:18px 20px 6px">`)
	for _, beat := range beats {
		if strings.TrimSpace(beat.body) == "" {
			continue
		}
		b.WriteString(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:0 0 12px"><tr>`)
		b.WriteString(`<td style="border-left:3px solid ` + beat.accent + `;padding:2px 0 2px 12px">`)
		b.WriteString(`<p style="margin:0 0 3px;color:` + beat.accent + `;font-family:` + monoStack + `;font-size:10px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;line-height:1.4">` + beat.tag + `</p>`)
		b.WriteString(`<p style="margin:0;color:` + colorInk + `;font-size:14px;line-height:1.55">` + formatDarkInlineText(beat.body) + `</p>`)
		b.WriteString(`</td></tr></table>`)
	}
	b.WriteString(`</td></tr></table>`)
	return template.HTML(b.String())
}

// formatDarkInlineText formats **bold** and `code` for copy sitting on dark tile surfaces.
func formatDarkInlineText(text string) string {
	escaped := html.EscapeString(text)
	styled := inlineBoldRe.ReplaceAllString(escaped, `<strong style="color:`+colorGold+`;font-weight:700">$1</strong>`)
	styled = inlineCodeRe.ReplaceAllString(styled, `<code style="font-family:`+monoStack+`;font-size:12px;background-color:`+colorTile+`;border:1px solid `+darkBorder+`;border-radius:5px;padding:1px 5px;color:`+colorTeal+`">$1</code>`)
	return styled
}

// SimilarNeighbor is one related problem unlocked by LinearBits' similarity kinship map.
type SimilarNeighbor struct {
	Title      string
	Difficulty string
	Relation   string // e.g. "Shared code shape", "Same family", "Same technique", "Same pattern"
	Why        string
	URL        string
}

func similarityClusterCard(anchorTitle, anchorPattern, anchorURL string, neighbors []SimilarNeighbor) template.HTML {
	if len(neighbors) == 0 {
		return ""
	}
	var b strings.Builder
	b.WriteString(sectionLabel("Similarity Kinship Map"))
	b.WriteString(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:0 0 22px">`)
	b.WriteString(`<tr><td class="lb-alt" bgcolor="` + colorSurfaceAlt + `" style="background-color:` + colorSurfaceAlt + `;border:1px solid ` + colorBorder + `;border-radius:16px;padding:18px 20px">`)
	if strings.TrimSpace(anchorTitle) != "" {
		b.WriteString(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:0 0 14px"><tr><td bgcolor="` + colorTile2 + `" style="background-color:` + colorTile2 + `;border:1px solid ` + darkBorder + `;border-left:4px solid ` + colorGold + `;border-radius:12px;padding:12px 14px">`)
		b.WriteString(`<p style="margin:0 0 3px;color:` + colorGold + `;font-family:` + monoStack + `;font-size:10px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase">Anchor problem you learn once</p>`)
		titleHTML := html.EscapeString(anchorTitle)
		if isHTTPURL(strings.TrimSpace(anchorURL)) {
			titleHTML = `<a href="` + html.EscapeString(strings.TrimSpace(anchorURL)) + `" target="_blank" rel="noopener" style="color:` + colorInk + `;text-decoration:none">` + titleHTML + ` &rarr;</a>`
		}
		b.WriteString(`<p style="margin:0;color:` + colorInk + `;font-size:16px;font-weight:800;line-height:1.3">` + titleHTML + `</p>`)
		if p := strings.TrimSpace(anchorPattern); p != "" {
			b.WriteString(`<p style="margin:4px 0 0;color:` + darkMuted + `;font-size:12px;line-height:1.45">` + html.EscapeString(p) + `</p>`)
		}
		b.WriteString(`</td></tr></table>`)
	}
	for i, n := range neighbors {
		if strings.TrimSpace(n.Title) == "" {
			continue
		}
		mb := "10px"
		if i == len(neighbors)-1 {
			mb = "0"
		}
		b.WriteString(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:0 0 ` + mb + `"><tr>`)
		b.WriteString(`<td class="lb-card" bgcolor="` + colorSurface + `" style="background-color:` + colorSurface + `;border:1px solid ` + colorBorder + `;border-radius:12px;padding:12px 14px">`)
		b.WriteString(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%"><tr>`)
		b.WriteString(`<td class="lb-digest-meta" valign="top">`)
		b.WriteString(`<p style="margin:0 0 5px;line-height:1.4">`)
		if rel := strings.TrimSpace(n.Relation); rel != "" {
			b.WriteString(pill(html.EscapeString(rel), ToneNeutral))
		}
		if diff := strings.TrimSpace(n.Difficulty); diff != "" {
			if strings.TrimSpace(n.Relation) != "" {
				b.WriteString(`&nbsp;&nbsp;`)
			}
			b.WriteString(pill(html.EscapeString(diff), difficultyTone(diff)))
		}
		b.WriteString(`</p>`)
		b.WriteString(`<p class="lb-h" style="margin:0 0 3px;color:` + colorText + `;font-size:15px;font-weight:800;line-height:1.35">` + html.EscapeString(n.Title) + `</p>`)
		if why := strings.TrimSpace(n.Why); why != "" {
			b.WriteString(`<p class="lb-p" style="margin:0;color:` + colorMuted + `;font-size:13px;line-height:1.5">` + formatRichPlainText(why) + `</p>`)
		}
		b.WriteString(`</td>`)
		if safe := strings.TrimSpace(n.URL); isHTTPURL(safe) {
			b.WriteString(`<td class="lb-opt-cta" align="right" valign="middle" style="padding-left:12px;white-space:nowrap">` +
				`<a class="lb-a" href="` + html.EscapeString(safe) + `" target="_blank" rel="noopener" style="color:` + colorBrand + `;font-size:12px;font-weight:800;text-decoration:none">Compare &rarr;</a></td>`)
		}
		b.WriteString(`</tr></table></td></tr></table>`)
	}
	b.WriteString(`</td></tr></table>`)
	return template.HTML(b.String())
}

// characterCard spotlights one Big O City guide with their real portrait,
// district badge, signature quote, and room link.
func characterCard(guideID, pitch, linkURL, linkText string) template.HTML {
	g, ok := guides[strings.ToLower(strings.TrimSpace(guideID))]
	if !ok {
		return ""
	}
	avatar := html.EscapeString(avatarURL(g.ID))
	var b strings.Builder
	b.WriteString(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:4px 0 22px">`)
	b.WriteString(`<tr><td class="lb-alt" bgcolor="` + colorSurfaceAlt + `" style="background-color:` + colorSurfaceAlt + `;border:1px solid ` + colorBorder + `;border-left:4px solid ` + colorGold + `;border-radius:16px;padding:16px 18px">`)
	b.WriteString(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%"><tr>`)
	b.WriteString(`<td width="64" valign="top" style="width:64px;padding-right:14px"><img src="` + avatar + `" width="56" height="56" alt="` + html.EscapeString(g.Name+", "+g.Title) + `" style="display:block;width:56px;height:56px;border:0;border-radius:999px"></td>`)
	b.WriteString(`<td valign="top">`)
	b.WriteString(`<p style="margin:0 0 4px;line-height:1.3">` + pill(html.EscapeString(g.District), ToneNeutral) + `</p>`)
	b.WriteString(`<p class="lb-h" style="margin:0 0 3px;color:` + colorText + `;font-size:16px;font-weight:800;line-height:1.3">` + html.EscapeString(g.Name) + ` <span class="lb-f" style="color:` + colorFaint + `;font-size:13px;font-weight:600">&middot; ` + html.EscapeString(g.Title) + `</span></p>`)
	if p := strings.TrimSpace(pitch); p != "" {
		b.WriteString(`<p class="lb-p" style="margin:0 0 6px;color:` + colorMuted + `;font-size:13px;line-height:1.55">` + formatRichPlainText(p) + `</p>`)
	}
	b.WriteString(`<p class="lb-a" style="margin:0;color:` + colorBrand + `;font-size:13px;font-style:italic;font-weight:600;line-height:1.45">&ldquo;` + html.EscapeString(g.Line) + `&rdquo;</p>`)
	if safe := strings.TrimSpace(linkURL); isHTTPURL(safe) {
		label := strings.TrimSpace(linkText)
		if label == "" {
			label = "Visit " + g.District
		}
		b.WriteString(`<p style="margin:8px 0 0"><a class="lb-a" href="` + html.EscapeString(safe) + `" target="_blank" rel="noopener" style="color:` + colorBrand + `;font-size:13px;font-weight:800;text-decoration:none">` + html.EscapeString(label) + `&nbsp;&rarr;</a></p>`)
	}
	b.WriteString(`</td></tr></table></td></tr></table>`)
	return template.HTML(b.String())
}

// castRosterGrid renders a 2-column grid of Big O City guides with their real
// portraits, districts, and signature roles (capped at 8 guides).
func castRosterGrid(heading string, guideIDs []string) template.HTML {
	resolved := make([]Guide, 0, len(guideIDs))
	seen := map[string]bool{}
	for _, id := range guideIDs {
		key := strings.ToLower(strings.TrimSpace(id))
		if g, ok := guides[key]; ok && !seen[key] {
			seen[key] = true
			resolved = append(resolved, g)
			if len(resolved) == 8 {
				break
			}
		}
	}
	if len(resolved) == 0 {
		return ""
	}
	var b strings.Builder
	if h := strings.TrimSpace(heading); h != "" {
		b.WriteString(sectionLabel(html.EscapeString(h)))
	}
	b.WriteString(boxTable + `<tr><td class="lb-alt" bgcolor="` + colorSurfaceAlt + `" style="background-color:` + colorSurfaceAlt + `;border:1px solid ` + colorBorder + `;border-radius:16px;padding:18px 16px 4px">`)
	b.WriteString(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%">`)
	for i := 0; i < len(resolved); i += 2 {
		b.WriteString(`<tr><td class="lb-col" width="50%" valign="top" style="width:50%;padding:0 8px 14px 0">` + castRosterCell(resolved[i]) + `</td>`)
		if i+1 < len(resolved) {
			b.WriteString(`<td class="lb-col" width="50%" valign="top" style="width:50%;padding:0 0 14px 8px">` + castRosterCell(resolved[i+1]) + `</td>`)
		} else {
			b.WriteString(`<td class="lb-col lb-hide-sm" width="50%" style="width:50%">&nbsp;</td>`)
		}
		b.WriteString(`</tr>`)
	}
	b.WriteString(`</table></td></tr></table>`)
	return template.HTML(b.String())
}

func castRosterCell(g Guide) string {
	src := html.EscapeString(avatarURL(g.ID))
	return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>` +
		`<td width="52" valign="top" style="width:52px;padding-right:10px"><img src="` + src + `" width="42" height="42" alt="` + html.EscapeString(g.Name) + `" style="display:block;width:42px;height:42px;border:0;border-radius:999px"></td>` +
		`<td valign="top"><p class="lb-p" style="margin:0;color:` + colorMuted + `;font-size:12px;line-height:1.45">` +
		`<strong class="lb-h" style="color:` + colorText + `;font-size:14px;font-weight:800;line-height:1.45">` + textOnly("- ") + html.EscapeString(g.Name) + `</strong><br>` +
		`<span class="lb-a" style="color:` + colorBrand + `;font-weight:700">` + html.EscapeString(g.District) + `</span><br>` +
		html.EscapeString(g.Title) + `</p></td>` +
		`</tr></table>`
}

// AnimationFrame is one keyframe beat inside a Visual Animation Walkthrough email.
type AnimationFrame struct {
	FrameLabel string // e.g. "Frame 1"
	Title      string
	State      string // Monospace state snapshot, e.g. "[2, 7, 11, 15]  L=0, R=3  sum=17 > 9"
	Body       string
}

func animationKeyframeStrip(heading string, frames []AnimationFrame) template.HTML {
	if len(frames) == 0 {
		return ""
	}
	var b strings.Builder
	if h := strings.TrimSpace(heading); h != "" {
		b.WriteString(sectionLabel(html.EscapeString(h)))
	}
	for i, f := range frames {
		if strings.TrimSpace(f.Title) == "" && strings.TrimSpace(f.State) == "" {
			continue
		}
		label := strings.TrimSpace(f.FrameLabel)
		if label == "" {
			label = "Frame " + strconv.Itoa(i+1)
		}
		b.WriteString(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:0 0 12px"><tr>`)
		b.WriteString(`<td class="lb-alt" bgcolor="` + colorSurfaceAlt + `" style="background-color:` + colorSurfaceAlt + `;border:1px solid ` + colorBorder + `;border-radius:14px;padding:14px 16px">`)
		b.WriteString(`<p style="margin:0 0 6px;line-height:1.3">` + pill(html.EscapeString(label), ToneSuccess) + `</p>`)
		if t := strings.TrimSpace(f.Title); t != "" {
			b.WriteString(`<p class="lb-h" style="margin:0 0 8px;color:` + colorText + `;font-size:15px;font-weight:800;line-height:1.35">` + html.EscapeString(t) + `</p>`)
		}
		if st := strings.TrimSpace(f.State); st != "" {
			b.WriteString(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:0 0 8px"><tr><td bgcolor="` + colorTile + `" style="background-color:` + colorTile + `;border:1px solid ` + darkBorder + `;border-radius:10px;padding:10px 12px"><p style="margin:0;color:` + colorTeal + `;font-family:` + monoStack + `;font-size:12px;font-weight:700;line-height:1.5;word-break:break-word">` + html.EscapeString(st) + `</p></td></tr></table>`)
		}
		if body := strings.TrimSpace(f.Body); body != "" {
			b.WriteString(`<p class="lb-p" style="margin:0;color:` + colorMuted + `;font-size:13px;line-height:1.55">` + formatRichPlainText(body) + `</p>`)
		}
		b.WriteString(`</td></tr></table>`)
	}
	return template.HTML(b.String())
}
