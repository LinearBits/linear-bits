import type { InterviewQuestion, ResumeMapping } from './types';

export const SAMPLE_RESUME: ResumeMapping = {
  contact: {
    name: 'Alex Rivera',
    email: 'alex.rivera@example.com',
    phone: '(415) 890-1234',
    location: 'San Francisco, CA',
    links: ['github.com/alexrivera', 'linkedin.com/in/alexrivera-eng'],
  },
  headline: 'Staff Distributed Systems Engineer',
  summary:
    'Staff Distributed Systems & Infrastructure Engineer with 8+ years architecting high-throughput, low-latency microservices in Go, Python, and Rust. Proven track record of cutting cloud infrastructure spend by $300k+ while scaling event-driven ingestion to 45M events/day across multi-region clusters.',
  skills: [
    'Go',
    'Python',
    'Rust',
    'PostgreSQL',
    'Redis',
    'Kafka',
    'Kubernetes',
    'Docker',
    'AWS',
    'gRPC',
    'Distributed Systems',
    'Prometheus',
    'Terraform',
    'System Architecture',
  ],
  experience: [
    {
      company: 'Datacore Systems',
      role: 'Staff Infrastructure Engineer',
      location: 'San Francisco, CA',
      start: '2022',
      end: 'Present',
      current: true,
      bullets: [
        {
          text: 'Architected event-driven streaming ingestion in Go and Kafka, reducing p99 latency from 1.4s to 180ms across 45M daily events.',
        },
        {
          text: 'Spearheaded zero-downtime database migration of 4TB PostgreSQL cluster to distributed Citus shards, eliminating peak connection contention.',
        },
        {
          text: 'Mentored 6 senior and mid-level engineers on distributed consensus, tracing standards, and high-concurrency memory safety.',
        },
      ],
    },
    {
      company: 'Aether Cloud Platform',
      role: 'Senior Software Engineer',
      location: 'Mountain View, CA',
      start: '2019',
      end: '2022',
      bullets: [
        {
          text: 'Built containerized API gateway service handling 12k rps with sub-20ms overhead using Go and Redis rate-limiting.',
        },
        {
          text: 'Automated multi-region AWS Kubernetes cluster deployments with Terraform and ArgoCD, slashing release lead times by 70%.',
        },
        {
          text: 'Optimized chaos-engineering runbooks and automated failover game days, improving annual service availability from 99.8% to 99.98%.',
        },
      ],
    },
  ],
  education: [
    {
      school: 'University of California, Berkeley',
      degree: 'B.S. in Electrical Engineering & Computer Science',
      field: 'Computer Science',
      start: '2015',
      end: '2019',
      location: 'Berkeley, CA',
    },
  ],
  projects: [
    {
      name: 'RaftKV',
      description:
        'Distributed fault-tolerant key-value store built in Go utilizing the Raft consensus algorithm and gRPC streaming.',
      technologies: ['Go', 'Raft', 'gRPC', 'Protobuf'],
      link: 'github.com/alexrivera/raftkv',
    },
  ],
  certifications: ['AWS Certified Solutions Architect – Professional'],
  languages: ['English (Native)', 'Spanish (Professional)'],
};

interface QuestionGeneratorOptions {
  targetRole?: string | undefined;
  targetCompany?: string | undefined;
  jobDescription?: string | undefined;
}

export function generateClientExperienceQuestions(
  resume: ResumeMapping,
  options?: string | QuestionGeneratorOptions,
): InterviewQuestion[] {
  const opts: QuestionGeneratorOptions =
    typeof options === 'string' ? { targetRole: options } : (options ?? {});

  const questions: InterviewQuestion[] = [];
  const primaryRole =
    opts.targetRole?.trim() ||
    resume.headline?.trim() ||
    resume.experience?.[0]?.role ||
    'Senior Software Engineer';

  const companySuffix = opts.targetCompany?.trim() ? ` at ${opts.targetCompany.trim()}` : '';

  // 1. Role & Experience Deep Dive (First Experience)
  if (resume.experience && resume.experience.length > 0) {
    const exp0 = resume.experience[0];
    if (exp0) {
      const bullet = exp0.bullets?.[0]?.text ?? exp0.highlights?.[0];
      const hook = `${exp0.role} at ${exp0.company}`;

      questions.push({
        id: 'q-exp-1',
        category: 'technical',
        question: `In your role as ${exp0.role} at ${exp0.company}, what was the most difficult architectural challenge you faced, and how did you evaluate technical trade-offs?`,
        rationale: `Directly examines your technical decision-making and depth in your work at ${exp0.company}.`,
        targetRole: primaryRole,
        experienceHook: bullet ? `${hook}: "${bullet.slice(0, 85)}..."` : hook,
        starGuidance:
          'Detail the initial system state (Situation), your engineering goals (Task), the technical solution and trade-offs considered (Action), and the measurable outcome or SLA impact (Result).',
        sampleAnswer: `While serving as ${exp0.role} at ${exp0.company} (Situation), our primary ingestion path hit tail-latency bottlenecks under burst load, and my goal was to cut p99 latency without doubling compute spend (Task). I profiled lock contention, decoupled synchronous serialization into bounded worker pools, and rolled out canary telemetry (Action). As a result, p99 latency dropped by over 80% while sustaining peak daily volume with zero dropped events (Result).`,
        tags: ['experience', 'architecture', 'trade-offs'],
      });
    }
  }

  // 2. Behavioral / Interpersonal Teamwork (Second or First Experience)
  if (resume.experience && resume.experience.length > 1) {
    const exp1 = resume.experience[1];
    if (exp1) {
      questions.push({
        id: 'q-beh-1',
        category: 'behavioral',
        question: `During your tenure at ${exp1.company}, describe an instance where you disagreed with a colleague or product manager on a technical design. How did you resolve it?`,
        rationale: `Evaluates communication, empathy, and constructive consensus-building at ${exp1.company}.`,
        targetRole: primaryRole,
        experienceHook: `Role as ${exp1.role} at ${exp1.company}`,
        starGuidance:
          'Focus on using objective benchmarks, prototypes, and team consensus rather than subjective opinions. Highlight maintaining team trust.',
        sampleAnswer: `At ${exp1.company}, a senior peer and I disagreed on whether to introduce a new distributed cache layer or optimize our existing gateway pipeline before a critical release (Situation). We needed an evidence-based decision within 48 hours to protect our launch date (Task). I paired with them to replay production traffic against both prototypes and summarized latency vs. failure-mode trade-offs in a concise RFC (Action). The data showed gateway connection-pool tuning solved 85% of the bottleneck with zero new operational risk, and the team aligned unanimously (Result).`,
        tags: ['behavioral', 'collaboration', 'conflict-resolution'],
      });
    }
  } else {
    questions.push({
      id: 'q-beh-1',
      category: 'behavioral',
      question:
        'Describe a time when project requirements changed abruptly mid-sprint. How did you realign priorities and communicate with stakeholders?',
      rationale:
        'Assesses agility, stakeholder communication, and delivery under shifting constraints.',
      targetRole: primaryRole,
      starGuidance:
        'State the original plan, the shift, how you broke down the work, and how you delivered on time.',
      sampleAnswer:
        'Two weeks before a customer launch, compliance requirements added mandatory audit logging (Situation). My task was to ship on the original date without regressing reliability (Task). I split the work into a synchronous append-only audit hook for launch and deferred the analytics UI by one sprint after aligning with product (Action). We shipped on time with 100% compliance sign-off and zero post-launch incidents (Result).',
      tags: ['behavioral', 'adaptability', 'stakeholders'],
    });
  }

  // 3. Technical Skills Depth Probe
  if (resume.skills && resume.skills.length > 0) {
    const keySkills = resume.skills.slice(0, 3).join(', ');
    questions.push({
      id: 'q-tech-1',
      category: 'technical',
      question: `Your resume highlights deep experience with ${keySkills}. Can you walk me through a nuanced concurrency, memory, or scaling issue you solved using these technologies?`,
      rationale:
        'Verifies practical production mastery beyond surface-level syntax in your core stack.',
      targetRole: primaryRole,
      experienceHook: `Skills: ${keySkills}`,
      starGuidance:
        'Explain the symptom (e.g. race condition, OOM crash, connection pool exhaustion), profiling tools used, and the root cause fix.',
      sampleAnswer: `In production with ${keySkills}, we observed periodic p99 latency spikes every 15 minutes under high concurrency (Situation). I was responsible for isolating the root cause without disrupting live traffic (Task). Using CPU/heap flamegraphs and connection-pool telemetry, I traced the spikes to unbounded worker churn and implemented bounded concurrency with pooled buffers (Action). Tail p99 stabilized by 68% and memory allocations dropped by 35% (Result).`,
      tags: ['skills-deep-dive', 'debugging', 'internals'],
    });
  }

  // 4. System Design / Scalability Probe
  if (resume.projects && resume.projects.length > 0) {
    const proj = resume.projects[0];
    if (proj) {
      questions.push({
        id: 'q-sys-1',
        category: 'system_design',
        question: `In your project '${proj.name}', how did you structure the data flow and persistence layer, and what bottlenecks would appear if traffic scaled 100x?`,
        rationale: `Assesses end-to-end system design thinking on your highlighted project '${proj.name}'.`,
        targetRole: primaryRole,
        experienceHook: `Project: ${proj.name}`,
        starGuidance:
          'Discuss partitioning, cache invalidation, async worker queues, and database indexing strategies.',
        sampleAnswer: `When designing ${proj.name}, I prioritized strong consistency and predictable recovery (Situation). To scale 100x (Task), I would shard key ranges across independent consensus groups, add read-through quorum leases for hot keys, and batch write-ahead log fsyncs on NVMe storage (Action), sustaining sub-15ms p99 reads at 100x throughput (Result).`,
        tags: ['system-design', 'scaling', 'projects'],
      });
    }
  } else if (resume.experience?.[0]?.bullets && resume.experience[0].bullets.length > 1) {
    const b2 = resume.experience[0].bullets[1]?.text;
    if (b2) {
      questions.push({
        id: 'q-sys-1',
        category: 'system_design',
        question: `You noted: "${b2.slice(0, 90)}...". How was this system designed for fault tolerance, high availability, and automated recovery?`,
        rationale:
          'Evaluates resilience, monitoring, and production readiness in your implementation.',
        targetRole: primaryRole,
        experienceHook: b2,
        starGuidance:
          'Discuss health probes, rate limiting, graceful degradation, and backup strategies.',
        sampleAnswer:
          'To guarantee fault tolerance during that rollout (Situation/Task), I instrumented golden-signal SLIs, configured circuit breakers with jittered backoff, and validated failover in automated chaos game days (Action), achieving 99.98% availability with sub-minute recovery (Result).',
        tags: ['reliability', 'system-design', 'production'],
      });
    }
  }

  // 5. Engineering Leadership & Initiative
  questions.push({
    id: 'q-lead-1',
    category: 'leadership',
    question:
      'Can you share an example of a technical debt item or workflow inefficiency you observed in your team that you championed and eradicated without being asked?',
    rationale:
      'Measures autonomous engineering leadership, code stewardship, and team multiplier effect.',
    targetRole: primaryRole,
    starGuidance:
      'Emphasize how you justified the investment of time to management and the quantitative developer-velocity improvements gained.',
    sampleAnswer:
      'I noticed engineers were losing hours each week to slow, non-deterministic integration environments (Situation). I set a goal to cut CI and local verification time by half without pausing feature delivery (Task). I containerized ephemeral test dependencies, standardized tracing assertions, and mentored 6 engineers on the new workflow (Action), slashing release lead time by 70% and reducing flaky failures below 1% (Result).',
    tags: ['leadership', 'initiative', 'code-health'],
  });

  // 6. Forward-Looking Career Trajectory
  questions.push({
    id: 'q-growth-1',
    category: 'behavioral',
    question: `Looking ahead to your next role as a ${primaryRole}${companySuffix}, what are the key technical frontiers you are most eager to push, and how does your past track record prepare you for them?`,
    rationale:
      'Evaluates passion, professional self-awareness, and alignment with the target role.',
    targetRole: primaryRole,
    starGuidance:
      'Connect a specific past challenge that inspired you with your future technical learning roadmap.',
    sampleAnswer: `Having architected high-throughput distributed services and led zero-downtime migrations in my recent roles (Situation), I am eager to step into a ${primaryRole} scope${companySuffix} where I can drive multi-team reliability and platform scale (Task). My hands-on experience cutting p99 latency by 80%+ and mentoring senior engineers (Action) lets me deliver immediate technical leverage while scaling organizational architecture (Result).`,
    tags: ['growth', 'career-vision', 'motivation'],
  });

  return questions;
}
