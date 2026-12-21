package resume

import (
	"errors"
	"net/http"
	"slices"

	"github.com/LinearBits/linear-bits/shared/aispend"
	openai "github.com/LinearBits/linear-bits/shared/llm"
	"github.com/LinearBits/linear-bits/shared/resumekit"
	"github.com/LinearBits/linear-bits/shared/resumeread"
)

// writeReadingError answers a résumé the AI provider could not read. There is
// no second parser to fall back to, so each case says what to do about it.
func writeReadingError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, resumeread.ErrUnreadable):
		writeResumeError(w, http.StatusUnprocessableEntity, "AI could not find résumé sections in this text. Check the text and try again.")
	case errors.Is(err, aispend.ErrSpendCeiling), errors.Is(err, aispend.ErrKillSwitch):
		writeAIError(w, "read the résumé", err)
	case errors.Is(err, openai.ErrNotConfigured):
		writeResumeError(w, http.StatusServiceUnavailable, "Reading a résumé needs an AI provider, and none is connected to this server.")
	default:
		status, message := openai.ErrorResponse(err, "The AI provider could not read this résumé. Try again in a moment.")
		writeResumeError(w, status, message)
	}
}

// studioResume is a reading in the flat shape the question coach and the ATS
// score work on.
func studioResume(read resumeread.Resume) resumekit.ResumeMapping {
	out := resumekit.ResumeMapping{
		Contact: resumekit.ContactInfo{
			Name: read.Contact.Name, Email: read.Contact.Email, Phone: read.Contact.Phone,
			Location: read.Contact.Location, Links: read.Contact.Links,
		},
		Headline:     read.Contact.Headline,
		Summary:      read.Summary,
		Skills:       []string{},
		Experience:   []resumekit.ExperienceEntry{},
		Education:    []resumekit.EducationEntry{},
		Projects:     []resumekit.ProjectEntry{},
		Awards:       read.Awards,
		Publications: read.Publications,
		Languages:    read.Languages,
	}
	for _, skill := range read.Skills {
		out.Skills = append(out.Skills, skill.Name)
		if skill.Category == "" {
			continue
		}
		group := slices.IndexFunc(out.SkillCategories, func(c resumekit.SkillCategory) bool { return c.Category == skill.Category })
		if group < 0 {
			out.SkillCategories = append(out.SkillCategories, resumekit.SkillCategory{Category: skill.Category})
			group = len(out.SkillCategories) - 1
		}
		out.SkillCategories[group].Skills = append(out.SkillCategories[group].Skills, skill.Name)
	}
	for _, job := range read.Experience {
		out.Experience = append(out.Experience, resumekit.ExperienceEntry{
			Company: job.Company, Role: job.Role, Location: job.Location,
			Start: job.Start, End: job.End, Bullets: studioBullets(job.Bullets),
		})
	}
	for _, project := range read.Projects {
		out.Projects = append(out.Projects, resumekit.ProjectEntry{
			Name: project.Name, Link: project.Link, Technologies: project.Tags, Bullets: studioBullets(project.Bullets),
		})
	}
	for _, degree := range read.Education {
		out.Education = append(out.Education, resumekit.EducationEntry{
			School: degree.School, Degree: degree.Degree, Location: degree.Location,
			Start: degree.Start, End: degree.End, Details: degree.Details,
		})
	}
	for _, credential := range read.Certifications {
		out.Certifications = append(out.Certifications, credential.Name)
	}
	return out
}

func studioBullets(bullets []resumeread.Bullet) []resumekit.ExperienceBullet {
	out := make([]resumekit.ExperienceBullet, len(bullets))
	for i, bullet := range bullets {
		out[i] = resumekit.ExperienceBullet{Text: bullet.Text, Tags: bullet.Tags}
	}
	return out
}
