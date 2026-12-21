package resumeread

import (
	"regexp"
	"strings"
)

// Resume is a read résumé. Its JSON is the résumé record Jobs stores and every
// screen draws, plus the headings and order the file itself uses.
type Resume struct {
	Contact        Contact           `json:"contact"`
	Summary        string            `json:"summary"`
	Skills         []Skill           `json:"skills"`
	Experience     []Experience      `json:"experience"`
	Projects       []Project         `json:"projects"`
	Education      []Education       `json:"education"`
	Certifications []Certification   `json:"certifications"`
	Awards         []string          `json:"awards"`
	Publications   []string          `json:"publications"`
	Languages      []string          `json:"languages"`
	SectionTitles  map[string]string `json:"sectionTitles"`
	SectionOrder   []string          `json:"sectionOrder"`
	TemplateID     string            `json:"templateId"`
	Glossary       []Term            `json:"glossary"`
}

type Contact struct {
	Name     string   `json:"name"`
	Headline string   `json:"headline"`
	Tagline  string   `json:"tagline"`
	Email    string   `json:"email"`
	Phone    string   `json:"phone"`
	Location string   `json:"location"`
	Links    []string `json:"links"`
}

type Skill struct {
	Name     string   `json:"name"`
	Category string   `json:"category"`
	Tags     []string `json:"tags"`
	Weight   float64  `json:"weight"`
}

type Bullet struct {
	Text string   `json:"text"`
	Tags []string `json:"tags"`
}

type Experience struct {
	Company  string   `json:"company"`
	Role     string   `json:"role"`
	Location string   `json:"location"`
	Start    string   `json:"start"`
	End      string   `json:"end"`
	Bullets  []Bullet `json:"bullets"`
}

type Project struct {
	Name    string   `json:"name"`
	Role    string   `json:"role"`
	Link    string   `json:"link"`
	Tags    []string `json:"tags"`
	Bullets []Bullet `json:"bullets"`
}

type Education struct {
	School   string `json:"school"`
	Degree   string `json:"degree"`
	Location string `json:"location"`
	Start    string `json:"start"`
	End      string `json:"end"`
	Details  string `json:"details"`
}

type Certification struct {
	Name   string `json:"name"`
	Issuer string `json:"issuer"`
	Date   string `json:"date"`
	URL    string `json:"url"`
}

// Term explains something on the résumé that a general reader would not know:
// what it is, and what to ask someone who says they used it.
type Term struct {
	Term string   `json:"term"`
	What string   `json:"what"`
	Ask  []string `json:"ask"`
}

const datePart = `(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+)?(?:\d{1,2}[/.-])?\d{4}(?:[/.-]\d{1,2})?`

var dateRangeOnlyRe = regexp.MustCompile(`(?i)^` + datePart + `\s*(?:-|–|—|to)\s*(?:` + datePart + `|present|current|now|today)$`)

// Usable reports whether the reading holds real sections. A date range in the
// employer or title field means the model lost track of which line belongs to
// which job, and guessing the neighbour it came from would be worse than
// saying so.
func (r Resume) Usable() bool {
	found := strings.TrimSpace(r.Summary) != ""
	for _, job := range r.Experience {
		for _, value := range []string{job.Company, job.Role} {
			value = strings.TrimSpace(value)
			if dateRangeOnlyRe.MatchString(value) {
				return false
			}
			found = found || value != ""
		}
	}
	for _, skill := range r.Skills {
		found = found || skill.Name != ""
	}
	for _, entry := range r.Education {
		found = found || entry.School != "" || entry.Degree != ""
	}
	for _, project := range r.Projects {
		found = found || project.Name != ""
	}
	return found
}
