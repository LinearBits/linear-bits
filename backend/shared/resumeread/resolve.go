package resumeread

import (
	"regexp"
	"strconv"
	"strings"
	"unicode"
	"unicode/utf8"
)

const (
	maxGlossaryTerms  = 16
	maxTermRunes      = 80
	maxMeaningRunes   = 260
	maxQuestionRunes  = 220
	maxQuestions      = 2
	maxHeadingRunes   = 60
	maxUnplacedLines  = 20
	minUnplacedWords  = 4
	placedWordOverlap = 0.6
)

var (
	referenceRe     = regexp.MustCompile(`^@\s*(\d{1,5})(?:\s*[-–]\s*@?(\d{1,5}))?$`)
	bareReferenceRe = regexp.MustCompile(`^(\d{1,5})(?:\s*[-–]\s*(\d{1,5}))?$`)
	sectionIDs      = map[string]bool{
		"summary": true, "skills": true, "experience": true, "projects": true, "education": true,
		"certifications": true, "awards": true, "publications": true, "languages": true,
	}
)

// resolver turns a reply into a Resume, remembering which lines were used so
// the lines the model skipped can be reported.
type resolver struct {
	src  source
	used []bool
	// headings counts the sections already taken from a line, because two
	// columns can print their headings side by side.
	headings map[int]int
}

func resolve(answer reply, src source) (Resume, []string) {
	r := &resolver{src: src, used: make([]bool, len(src.lines)), headings: map[int]int{}}
	out := Resume{
		Contact:        answer.Contact,
		Summary:        r.passage(answer.Summary),
		Skills:         []Skill{},
		Experience:     []Experience{},
		Projects:       []Project{},
		Education:      []Education{},
		Certifications: []Certification{},
		Awards:         r.passages(answer.Awards),
		Publications:   r.passages(answer.Publications),
		Languages:      tidyAll(answer.Languages),
		SectionTitles:  map[string]string{},
		SectionOrder:   []string{},
		TemplateID:     strings.TrimSpace(answer.TemplateID),
		Glossary:       []Term{},
	}
	for _, value := range []*string{
		&out.Contact.Name, &out.Contact.Headline, &out.Contact.Tagline,
		&out.Contact.Email, &out.Contact.Phone, &out.Contact.Location,
	} {
		*value = r.short(*value)
	}
	out.Contact.Links = tidyAll(out.Contact.Links)

	seen := map[string]bool{}
	for _, group := range answer.Skills {
		category := strings.TrimSuffix(r.short(group.Category), ":")
		for _, name := range tidyAll(group.Names) {
			key := strings.ToLower(name)
			if seen[key] || referenceRe.MatchString(name) {
				continue
			}
			seen[key] = true
			out.Skills = append(out.Skills, Skill{Name: name, Category: category, Tags: []string{key}, Weight: 1})
		}
	}
	for _, job := range answer.Experience {
		entry := Experience{
			Company: r.short(job.Company), Role: r.short(job.Role), Location: r.short(job.Location),
			Start: tidy(job.Start), End: tidy(job.End), Bullets: r.bullets(job.Bullets),
		}
		if entry.Company != "" || entry.Role != "" || len(entry.Bullets) > 0 {
			out.Experience = append(out.Experience, entry)
		}
	}
	for _, project := range answer.Projects {
		entry := Project{
			Name: r.short(project.Name), Role: r.short(project.Role), Link: tidy(project.Link),
			Tags: tidyAll(project.Tags), Bullets: r.bullets(project.Bullets),
		}
		if entry.Name != "" || len(entry.Bullets) > 0 {
			out.Projects = append(out.Projects, entry)
		}
	}
	for _, degree := range answer.Education {
		entry := Education{
			School: r.short(degree.School), Degree: r.short(degree.Degree), Location: r.short(degree.Location),
			Start: tidy(degree.Start), End: tidy(degree.End), Details: r.reference(degree.Details, false),
		}
		if entry.School != "" || entry.Degree != "" {
			out.Education = append(out.Education, entry)
		}
	}
	for _, credential := range answer.Certifications {
		entry := Certification{
			Name: r.short(credential.Name), Issuer: r.short(credential.Issuer),
			Date: tidy(credential.Date), URL: tidy(credential.URL),
		}
		if entry.Name != "" {
			out.Certifications = append(out.Certifications, entry)
		}
	}
	for _, section := range answer.Sections {
		r.heading(&out, strings.ToLower(strings.TrimSpace(section.ID)), section.Line)
	}
	whole := foldWords(strings.Join(src.lines, "\n"))
	tagBullets(&out)
	out.Glossary = glossary(answer.Glossary, whole)
	return out, r.unplaced(out)
}

// passage is a long-text field: a reference, or text the model had to write out.
func (r *resolver) passage(value string) string { return r.reference(value, true) }

// short is a field that should be written out. A model that referenced a line
// anyway gets that line, which is what it meant.
func (r *resolver) short(value string) string { return r.reference(value, false) }

func (r *resolver) reference(value string, bare bool) string {
	value = strings.TrimSpace(value)
	match := referenceRe.FindStringSubmatch(value)
	if match == nil && bare {
		match = bareReferenceRe.FindStringSubmatch(value)
	}
	if match == nil {
		return trimBullet(tidy(value))
	}
	first, _ := strconv.Atoi(match[1])
	last := first
	if match[2] != "" {
		last, _ = strconv.Atoi(match[2])
	}
	text, ok := r.src.passage(first, last)
	if !ok {
		return ""
	}
	for i := first - 1; i < last; i++ {
		r.used[i] = true
	}
	return tidy(text)
}

func (r *resolver) passages(values []string) []string {
	out := make([]string, 0, len(values))
	for _, value := range values {
		if text := r.passage(value); text != "" {
			out = append(out, text)
		}
	}
	return out
}

func (r *resolver) bullets(values []string) []Bullet {
	out := make([]Bullet, 0, len(values))
	seen := map[string]bool{}
	for _, text := range r.passages(values) {
		if !seen[text] {
			seen[text] = true
			out = append(out, Bullet{Text: text, Tags: []string{}})
		}
	}
	return out
}

func (r *resolver) heading(out *Resume, id string, line int) {
	if !sectionIDs[id] {
		return
	}
	for _, known := range out.SectionOrder {
		if known == id {
			return
		}
	}
	out.SectionOrder = append(out.SectionOrder, id)
	if line < 1 || line > len(r.src.lines) {
		return
	}
	columns := strings.Split(r.src.lines[line-1], columnGap)
	column := min(r.headings[line], len(columns)-1)
	r.headings[line]++
	title := strings.TrimSpace(strings.TrimRight(tidy(columns[column]), ":|–—- "))
	if title != "" && utf8.RuneCountInString(title) <= maxHeadingRunes {
		out.SectionTitles[id] = title
		r.used[line-1] = true
	}
}

// unplaced lists source lines that ended up in no field, so a person can be
// shown what the reading missed. Short lines (dates, places) are not worth it.
func (r *resolver) unplaced(out Resume) []string {
	placed := map[string]bool{}
	for _, value := range writtenOut(out) {
		for _, word := range strings.Fields(foldWords(value)) {
			placed[word] = true
		}
	}
	missed := []string{}
	for i, line := range r.src.lines {
		words := strings.Fields(foldWords(line))
		if r.used[i] || len(words) < minUnplacedWords {
			continue
		}
		found := 0
		for _, word := range words {
			if placed[word] {
				found++
			}
		}
		if float64(found) < placedWordOverlap*float64(len(words)) {
			missed = append(missed, line)
			if len(missed) == maxUnplacedLines {
				break
			}
		}
	}
	return missed
}

func writtenOut(r Resume) []string {
	c := r.Contact
	out := append([]string{c.Name, c.Headline, c.Tagline, c.Email, c.Phone, c.Location, r.Summary}, c.Links...)
	for _, skill := range r.Skills {
		out = append(out, skill.Name, skill.Category)
	}
	for _, job := range r.Experience {
		out = append(out, job.Company, job.Role, job.Location, job.Start, job.End)
		out = append(out, bulletTexts(job.Bullets)...)
	}
	for _, project := range r.Projects {
		out = append(out, project.Name, project.Role, project.Link)
		out = append(append(out, project.Tags...), bulletTexts(project.Bullets)...)
	}
	for _, degree := range r.Education {
		out = append(out, degree.School, degree.Degree, degree.Location, degree.Start, degree.End, degree.Details)
	}
	for _, credential := range r.Certifications {
		out = append(out, credential.Name, credential.Issuer, credential.Date, credential.URL)
	}
	return append(append(append(out, r.Awards...), r.Publications...), r.Languages...)
}

func bulletTexts(bullets []Bullet) []string {
	out := make([]string, len(bullets))
	for i, bullet := range bullets {
		out[i] = bullet.Text
	}
	return out
}

// tagBullets marks each bullet with the résumé's own skills it mentions.
func tagBullets(out *Resume) {
	vocabulary := []string{}
	seen := map[string]bool{}
	add := func(name string) {
		if key := strings.ToLower(name); !seen[key] {
			seen[key] = true
			vocabulary = append(vocabulary, key)
		}
	}
	for _, skill := range out.Skills {
		add(skill.Name)
	}
	for _, project := range out.Projects {
		for _, tag := range project.Tags {
			add(tag)
		}
	}
	tag := func(bullets []Bullet) {
		for i := range bullets {
			folded := foldWords(bullets[i].Text)
			for _, name := range vocabulary {
				if containsWords(folded, foldWords(name)) {
					bullets[i].Tags = append(bullets[i].Tags, name)
				}
			}
		}
	}
	for i := range out.Experience {
		tag(out.Experience[i].Bullets)
	}
	for i := range out.Projects {
		tag(out.Projects[i].Bullets)
	}
}

// glossary keeps the explained terms that really are on the résumé. Text
// inside a résumé can try to steer the model, so nothing else gets through.
func glossary(terms []Term, whole string) []Term {
	out := []Term{}
	seen := map[string]bool{}
	for _, term := range terms {
		name, what := tidy(term.Term), tidy(term.What)
		key := foldWords(name)
		if key == "" || what == "" || seen[key] || utf8.RuneCountInString(name) > maxTermRunes || !containsWords(whole, key) {
			continue
		}
		seen[key] = true
		ask := []string{}
		for _, question := range tidyAll(term.Ask) {
			if len(ask) < maxQuestions {
				ask = append(ask, clip(question, maxQuestionRunes))
			}
		}
		out = append(out, Term{Term: name, What: clip(what, maxMeaningRunes), Ask: ask})
		if len(out) == maxGlossaryTerms {
			break
		}
	}
	return out
}

func tidy(value string) string { return strings.Join(strings.Fields(value), " ") }

func tidyAll(values []string) []string {
	out := make([]string, 0, len(values))
	for _, value := range values {
		if value = tidy(value); value != "" {
			out = append(out, value)
		}
	}
	return out
}

func clip(value string, max int) string {
	runes := []rune(value)
	if len(runes) <= max {
		return value
	}
	return strings.TrimSpace(string(runes[:max-1])) + "…"
}

// foldWords lowercases text and leaves one space between words. Characters that
// belong to technology names ("C++", "C#", ".NET", "CI/CD") stay.
func foldWords(value string) string {
	var b strings.Builder
	b.Grow(len(value))
	space := false
	for _, r := range value {
		if unicode.IsLetter(r) || unicode.IsDigit(r) || r == '+' || r == '#' || r == '/' {
			if space && b.Len() > 0 {
				b.WriteByte(' ')
			}
			space = false
			b.WriteRune(unicode.ToLower(r))
			continue
		}
		space = true
	}
	return b.String()
}

// Mentions reports whether text names term as whole words, whatever the case
// or punctuation around it.
func Mentions(text, term string) bool { return containsWords(foldWords(text), foldWords(term)) }

func containsWords(folded, words string) bool {
	if words == "" {
		return false
	}
	// A slash joins one name ("CI/CD") or parts two ("Python/Flask").
	return strings.Contains(" "+folded+" ", " "+words+" ") ||
		strings.Contains(" "+strings.ReplaceAll(folded, "/", " ")+" ", " "+words+" ")
}
