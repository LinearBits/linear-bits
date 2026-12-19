# LinearBits Learn — Product Context

LinearBits Learn is the visual, interactive computer-science and technical interview preparation workspace inside LinearBits (`web/`).

## Primary Audiences

1. **CS students & self-learners** building durable intuition for data structures, algorithms, complexity, and software engineering fundamentals from scratch.
2. **Job seekers & technical interview candidates** preparing for coding screens, company-specific hiring loops, timed assessments, system design, debugging, and full-stack Q&A — connected to verified certifications, resumes, and Linear Jobs where enabled.

## Core Learning Loop

`Goal / Placement Check → Course or Practice Plan → Visual Memory & Concept Study → Runnable Code Studio → Timed Mock / Checkpoint → Unified Mistakes & Spaced Review → Career Handoff`

## Product Surfaces & Canonical Names

| Route | Canonical Name | Purpose |
| --- | --- | --- |
| `/learn` | **My Learning** | Personal learning hub (browser-local hub for Free signed-in learners, full synced Command Center for Pro, interactive warm-up launchpad for guests) |
| `/start` | **Start** | Fast 1-screen goal picker (CS fundamentals vs. Interview prep + timeline) with one-click jump into Two Sum |
| `/learn/map` | **Courses** | Track roadmap, multi-topic tracks, and course syllabi |
| `/learn/studio` | **Problems** | Filterable problem library and runnable coding studio |
| `/learn/plans` | **Practice** | Curated sets, goal-aware defaults, company hiring playbooks, custom schedules, and timed mock assessments |
| `/learn/memory` | **Memory System** | Grammar decoder, illustrated rooms, 2D/3D worlds, mind maps, Memory Alphabet, and Code to Pattern |
| `/learn/tech` | **Full-Stack Hub** | Full-stack definitions, theory Q&A, quizzes, flashcards, code snippets, and incident triage |
| `/learn/dojo` | **Game Dojos** | Pattern arcade, duels, and recall quizzes |
| `/learn/scratch` | **My Scratch** | Personal code scratchpad, notes, bookmarks, and tags |
| `/learn/analytics` | **Analytics** | Canonical readiness, retention curve, velocity, skill radar, saved AI Coach library, and telemetry exports |
| `/learn/certifications` | **Certifications** | Shareable DSA awards and resume handoff |
| `/interviews` | **Mock Interviews** | Shared study boards and live scheduling |

## Readiness & Monetization Principles

- One canonical readiness formula (`web/src/domain/learn/readinessScore.ts`): catalog coverage (45%) + attempt accuracy (35%) + weekly cadence (20%). Unmeasured pillars display `"Not enough data"` instead of inflated floors.
- Free signed-in learners get a useful browser-local Learning Hub on `/learn` and diagnostic check without being locked out behind an arcade wall; Pro unlocks cloud sync, FSRS review scheduling, AI Coach persistence, L4/L5+ company loop rubrics, and verified signed credentials.
- Billing, quota, and allowance panels live out of the primary study hero flow (with active warnings surfacing only when relevant).
