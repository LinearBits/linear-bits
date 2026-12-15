package resumekit

import (
	"regexp"
	"strings"
	"unicode"
)

func splitResumeSections(text string) (map[string]string, []string) {
	out := map[string]string{}
	seen := map[string]bool{}
	var recognized []string
	current := "header"
	var buf strings.Builder

	flush := func() {
		body := strings.TrimSpace(buf.String())
		if body != "" {
			if out[current] != "" {
				out[current] += "\n" + body
			} else {
				out[current] = body
			}
			if current != "header" && !seen[current] {
				seen[current] = true
				recognized = append(recognized, current)
			}
		}
		buf.Reset()
	}

	for _, line := range strings.Split(text, "\n") {
		if kind, ok := classifySectionHeader(line); ok {
			flush()
			current = kind
			continue
		}
		if buf.Len() > 0 {
			buf.WriteByte('\n')
		}
		buf.WriteString(line)
	}
	flush()
	return out, recognized
}

func classifySectionHeader(line string) (string, bool) {
	s := strings.TrimSpace(line)
	s = strings.Trim(s, "#*-_:")
	s = strings.TrimSpace(s)
	if s == "" || len(s) > 48 {
		return "", false
	}
	compact := strings.ToLower(strings.Join(strings.Fields(s), " "))
	switch compact {
	case "summary", "professional summary", "executive summary", "profile", "about", "about me", "objective", "career objective":
		return "summary", true
	case "skills", "technical skills", "core skills", "key skills", "technologies", "tech stack", "core competencies", "expertise":
		return "skills", true
	case "experience", "work experience", "professional experience", "employment", "work history", "employment history", "relevant experience":
		return "experience", true
	case "projects", "personal projects", "selected projects", "key projects", "notable projects":
		return "projects", true
	case "education", "academic background", "academics":
		return "education", true
	case "certifications", "certificates", "licenses", "licenses & certifications", "licenses and certifications":
		return "certifications", true
	default:
		return "", false
	}
}

func parseSkillsSection(body, fullText string) []string {
	var names []string
	for _, line := range strings.Split(strings.TrimSpace(body), "\n") {
		line = strings.TrimSpace(line)
		if line == "" {
			continue
		}
		if i := strings.Index(line, ":"); i > 0 && i < 40 {
			line = strings.TrimSpace(line[i+1:])
		}
		for _, sep := range []string{"·", "•", "|", ";"} {
			line = strings.ReplaceAll(line, sep, ",")
		}
		for _, part := range strings.Split(line, ",") {
			name := strings.Trim(strings.TrimSpace(part), "-–—•*")
			name = strings.TrimSpace(name)
			if name != "" && len(name) <= 48 {
				names = append(names, name)
			}
		}
	}

	for _, skill := range commonSkillPatterns {
		if skill.re.MatchString(fullText) {
			names = append(names, skill.name)
		}
	}

	names = uniqueNonEmpty(names)
	if len(names) > 40 {
		names = names[:40]
	}
	return names
}

func parseExperienceSection(body string) []ExperienceEntry {
	body = strings.TrimSpace(body)
	if body == "" {
		return nil
	}
	blocks := splitBlocks(body)
	out := make([]ExperienceEntry, 0, len(blocks))
	for _, block := range blocks {
		if exp, ok := parseExperienceBlock(block); ok {
			out = append(out, exp)
		}
		if len(out) >= 12 {
			break
		}
	}
	return out
}

func parseExperienceBlock(block string) (ExperienceEntry, bool) {
	lines := nonEmptyLines(block)
	if len(lines) == 0 {
		return ExperienceEntry{}, false
	}
	header := lines[0]
	role, company := "", ""
	start, end := "", ""
	if m := dateRangeRe.FindStringSubmatch(header); len(m) == 3 {
		start, end = m[1], m[2]
		header = strings.TrimSpace(dateRangeRe.ReplaceAllString(header, ""))
		header = strings.TrimRight(header, " |·•-–—")
	}
	if m := expHeaderRe.FindStringSubmatch(header); len(m) >= 3 {
		left, right := strings.TrimSpace(m[1]), strings.TrimSpace(m[2])
		if looksLikeRole(left) && !looksLikeRole(right) {
			role, company = left, right
		} else if looksLikeRole(right) && !looksLikeRole(left) {
			company, role = left, right
		} else {
			role, company = left, right
		}
		if len(m) >= 4 && strings.TrimSpace(m[3]) != "" && start == "" {
			if dm := dateRangeRe.FindStringSubmatch(m[3]); len(dm) == 3 {
				start, end = dm[1], dm[2]
			}
		}
	} else {
		role = header
	}
	if start == "" {
		for _, line := range lines[1:] {
			if m := dateRangeRe.FindStringSubmatch(line); len(m) == 3 {
				start, end = m[1], m[2]
				break
			}
		}
	}

	var bullets []ExperienceBullet
	var highlights []string
	for _, line := range lines[1:] {
		line = strings.TrimSpace(line)
		if dateRangeRe.MatchString(line) && len(line) < 40 {
			continue
		}
		line = strings.TrimLeft(line, "•-*–—·")
		line = strings.TrimSpace(line)
		if line == "" {
			continue
		}
		if company == "" && !looksLikeRole(line) && len(bullets) == 0 && len(strings.Fields(line)) <= 6 {
			company = line
			continue
		}
		bullets = append(bullets, ExperienceBullet{Text: line})
		highlights = append(highlights, line)
		if len(bullets) >= 12 {
			break
		}
	}

	if role == "" && company == "" {
		return ExperienceEntry{}, false
	}
	lowerEnd := strings.ToLower(end)
	current := lowerEnd == "present" || lowerEnd == "current" || lowerEnd == "now"

	return ExperienceEntry{
		Company:    company,
		Role:       role,
		Start:      start,
		End:        end,
		Current:    current,
		Highlights: highlights,
		Bullets:    bullets,
	}, true
}

func looksLikeRole(s string) bool {
	lower := strings.ToLower(s)
	for _, kw := range []string{
		"engineer", "developer", "manager", "director", "lead", "architect",
		"analyst", "consultant", "designer", "scientist", "intern", "founder",
		"officer", "specialist", "principal", "staff", "vp", "head",
	} {
		if strings.Contains(lower, kw) {
			return true
		}
	}
	return false
}

func parseProjectsSection(body string) []ProjectEntry {
	body = strings.TrimSpace(body)
	if body == "" {
		return nil
	}
	var out []ProjectEntry
	for _, block := range splitBlocks(body) {
		lines := nonEmptyLines(block)
		if len(lines) == 0 {
			continue
		}
		name := strings.TrimSpace(strings.TrimLeft(lines[0], "•-*–—·"))
		var bullets []ExperienceBullet
		var descParts []string
		for _, line := range lines[1:] {
			cleaned := strings.TrimSpace(strings.TrimLeft(strings.TrimSpace(line), "•-*–—·"))
			if cleaned == "" {
				continue
			}
			bullets = append(bullets, ExperienceBullet{Text: cleaned})
			descParts = append(descParts, cleaned)
		}
		out = append(out, ProjectEntry{
			Name:        name,
			Description: strings.Join(descParts, " "),
			Bullets:     bullets,
		})
		if len(out) >= 10 {
			break
		}
	}
	return out
}

func parseEducationSection(body string) []EducationEntry {
	body = strings.TrimSpace(body)
	if body == "" {
		return nil
	}
	var out []EducationEntry
	for _, block := range splitBlocks(body) {
		lines := nonEmptyLines(block)
		if len(lines) == 0 {
			continue
		}
		edu := EducationEntry{}
		first := lines[0]
		if parts := strings.Split(first, " - "); len(parts) >= 2 {
			edu.School = strings.TrimSpace(parts[0])
			edu.Degree = strings.TrimSpace(strings.Join(parts[1:], " - "))
		} else if parts := strings.Split(first, " — "); len(parts) >= 2 {
			edu.School = strings.TrimSpace(parts[0])
			edu.Degree = strings.TrimSpace(strings.Join(parts[1:], " — "))
		} else {
			edu.School = first
			if len(lines) > 1 {
				edu.Degree = lines[1]
			} else {
				edu.Degree = "Degree"
			}
		}
		if m := dateRangeRe.FindStringSubmatch(block); len(m) == 3 {
			edu.Start, edu.End = m[1], m[2]
		}
		out = append(out, edu)
		if len(out) >= 6 {
			break
		}
	}
	return out
}

func parseListSection(body string) []string {
	var out []string
	for _, line := range nonEmptyLines(body) {
		line = strings.TrimSpace(strings.TrimLeft(line, "•-*–—·"))
		if line != "" {
			out = append(out, line)
		}
	}
	return uniqueNonEmpty(out)
}

func splitBlocks(body string) []string {
	parts := strings.Split(body, "\n\n")
	var out []string
	for _, p := range parts {
		if p = strings.TrimSpace(p); p != "" {
			out = append(out, p)
		}
	}
	if len(out) > 1 {
		return out
	}
	lines := nonEmptyLines(body)
	if len(lines) == 0 {
		return nil
	}
	var blocks []string
	var cur []string
	flush := func() {
		if len(cur) > 0 {
			blocks = append(blocks, strings.Join(cur, "\n"))
			cur = nil
		}
	}
	for i, line := range lines {
		if i > 0 && looksLikeExperienceHeader(line) {
			flush()
		}
		cur = append(cur, line)
	}
	flush()
	return blocks
}

func looksLikeExperienceHeader(line string) bool {
	line = strings.TrimSpace(line)
	if strings.HasPrefix(line, "•") || strings.HasPrefix(line, "-") || strings.HasPrefix(line, "*") {
		return false
	}
	if dateRangeRe.MatchString(line) {
		return true
	}
	return expHeaderRe.MatchString(line) && !strings.HasPrefix(strings.ToLower(line), "responsib")
}

func nonEmptyLines(s string) []string {
	var out []string
	for _, line := range strings.Split(s, "\n") {
		if line = strings.TrimSpace(line); line != "" {
			out = append(out, line)
		}
	}
	return out
}

func firstMatch(re *regexp.Regexp, s string) string {
	return strings.TrimSpace(re.FindString(s))
}

func extractPhone(s string) string {
	for _, cand := range phoneRe.FindAllString(s, -1) {
		cand = strings.TrimSpace(cand)
		if cand == "" || yearRangeRe.MatchString(cand) {
			continue
		}
		digits := 0
		for _, r := range cand {
			if unicode.IsDigit(r) {
				digits++
			}
		}
		if digits >= 10 && digits <= 15 {
			return cand
		}
	}
	return ""
}

func uniqueNonEmpty(in []string) []string {
	seen := make(map[string]struct{}, len(in))
	out := make([]string, 0, len(in))
	for _, s := range in {
		s = strings.TrimRight(strings.TrimSpace(s), ".,);]")
		if s == "" {
			continue
		}
		key := strings.ToLower(s)
		if _, ok := seen[key]; ok {
			continue
		}
		seen[key] = struct{}{}
		out = append(out, s)
	}
	return out
}

type skillPattern struct {
	name string
	re   *regexp.Regexp
}

var commonSkillPatterns = compileSkillPatterns(
	"Python", "Go", "Golang", "JavaScript", "TypeScript", "React", "Next.js", "Vue", "Node.js",
	"Java", "C++", "C#", "Rust", "SQL", "PostgreSQL", "MySQL", "MongoDB", "Redis",
	"Docker", "Kubernetes", "AWS", "GCP", "Azure", "Git", "GraphQL", "REST", "gRPC",
	"Linux", "CI/CD", "Kafka", "Elasticsearch", "Spark", "TensorFlow", "PyTorch", "Terraform",
	"Prometheus", "Distributed Systems", "System Architecture", "Microservices",
)

func compileSkillPatterns(skills ...string) []skillPattern {
	out := make([]skillPattern, len(skills))
	for i, skill := range skills {
		// \b after a trailing symbol ("C++", "C#") needs a word character next,
		// so "C++ developer" never matched; a symbol ends at a non-word or end.
		end := `\b`
		if last := skill[len(skill)-1]; !isASCIIWordByte(last) {
			end = `(?:\W|$)`
		}
		out[i] = skillPattern{name: skill, re: regexp.MustCompile(`(?i)\b` + regexp.QuoteMeta(skill) + end)}
	}
	return out
}

func isASCIIWordByte(b byte) bool {
	return b == '_' || b >= '0' && b <= '9' || b >= 'a' && b <= 'z' || b >= 'A' && b <= 'Z'
}
