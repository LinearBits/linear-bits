import { certList, type ResumeMapping } from '@/platform/api/resumesApi';

/** Plain reading view for standalone Learn builds without the Jobs package. */
export function ResumeDocument({
  resume,
}: {
  resume: Partial<ResumeMapping>;
  audience: 'interviewer';
  eager?: boolean;
  showContact?: boolean;
  onAddQuestion?: (question: string) => void;
  isAdded?: (question: string) => boolean;
}) {
  const sections = [
    ['Summary', [resume.summary]],
    [
      'Experience',
      resume.experience?.flatMap((job) => [
        [job.role, job.company, job.start, job.end || (job.current ? 'Present' : '')]
          .filter(Boolean)
          .join(' · '),
        ...job.bullets.map((bullet) => bullet.text),
      ]),
    ],
    [
      'Projects',
      resume.projects?.flatMap((project) => [
        [project.name, project.role].filter(Boolean).join(' · '),
        ...project.bullets.map((bullet) => bullet.text),
      ]),
    ],
    ['Skills', resume.skills?.map((skill) => skill.name)],
    [
      'Education',
      resume.education?.map((entry) =>
        [entry.degree, entry.school, entry.start, entry.end, entry.details]
          .filter(Boolean)
          .join(' · '),
      ),
    ],
    [
      'Certifications',
      certList(resume.certifications).map((cert) =>
        [cert.name, cert.issuer, cert.date].filter(Boolean).join(' · '),
      ),
    ],
    ['Awards', resume.awards],
    ['Publications', resume.publications],
    ['Languages', resume.languages],
  ] as const;

  return (
    <div>
      {sections.map(([title, lines]) => {
        const visible = lines?.filter(Boolean);
        return visible?.length ? (
          <section key={title}>
            <h3>{title}</h3>
            {visible.map((line, index) => (
              <p key={index} dir="auto">
                {line}
              </p>
            ))}
          </section>
        ) : null;
      })}
    </div>
  );
}
