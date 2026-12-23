import {
  BookMarkedIcon,
  DoorOpenIcon,
  FolderTreeIcon,
  GaugeCircleIcon,
  GiftIcon,
  GraduationCapIcon,
  ImagesIcon,
  LayoutGridIcon,
  LibraryBigIcon,
  ListPlusIcon,
  NetworkIcon,
  ShieldCheckIcon,
  UsersRoundIcon,
} from 'lucide-react';
import type { AdminTabOption } from '@admin/shell/AdminTabs';
import type { AdminInfo } from '@admin/shell/InfoPopover';

/**
 * Content Studio's section and sub-section tabs, each with the copy its eye
 * button shows: what the tab is for, what an operator can do there, and the
 * grant or caveat that goes with it.
 */

export type ContentPageTab =
  'catalog' | 'courses' | 'structure' | 'memory' | 'quality' | 'access' | 'plans';
export type MemoryTab = 'scenes' | 'rooms' | 'language' | 'articles';
export type QualityTab = 'health' | 'coaching' | 'qa';
export type AccessTab = 'paywalls' | 'rules' | 'set' | 'picker';

export const PLANS_INFO: AdminInfo = {
  summary:
    'The starter study plans learners pick from in Plans: an ordered list of catalog items with a title, tagline, icon and time budget.',
  points: [
    'Create a draft, add and order catalog items, then publish it to learners.',
    'Archive to hide a template from new learners; restore puts it back as a draft.',
    'Reorder templates with the list arrows and export the listed rows as CSV (audited).',
  ],
  note: 'A template a learner plan references cannot be deleted, and the Free Practice source template is protected from archive and delete.',
};

export const COURSES_INFO: AdminInfo = {
  summary:
    'Every course grouped by track: where it comes from (built in, or a course pack in its own repository), how its material splits into lessons, problems and checkpoints, and what still needs work.',
  points: [
    'Filter to courses that need attention, have drafts, or come from packs; group by track or source.',
    'Expand a course for its per-section counts and health issues.',
    'Edit opens the course in Catalog; the external-link button opens the learner syllabus.',
  ],
  note: 'Read-only overview. Pack courses are installed at release time from the pack catalog; uninstalling a pack archives its courses and keeps learner progress.',
};

export const BASE_PAGE_TABS: readonly AdminTabOption<ContentPageTab>[] = [
  {
    id: 'catalog',
    label: 'Catalog',
    icon: FolderTreeIcon,
    info: {
      summary:
        'The course tree — courses, topics and items — with the editor for whatever you select beside it. A problem item links to a problem whose solutions, quiz and checkpoints are edited here too.',
      points: [
        'Search the tree and open any course, topic or item in the editor.',
        'Create drafts with Guided creation or the + buttons in the tree; new items stay drafts until published.',
        'Publish, unpublish, duplicate a reading or quiz item, and read an item’s revision history.',
        'Cmd/Ctrl+S saves the open editor.',
      ],
      note: 'Browsing needs Content Studio view; creating, editing and permanent deletion each need their own action grant. A new problem item creates its linked problem in the same transaction.',
    },
  },
  { id: 'courses', label: 'Courses', icon: LibraryBigIcon, info: COURSES_INFO },
  {
    id: 'structure',
    label: 'Structure',
    icon: NetworkIcon,
    info: {
      summary:
        'How learners find content: Browse tracks and categories, pattern cards, the Library’s lead rows and the tech-skills knowledge base.',
      points: [
        'Taxonomy — tracks group categories; a category reaches Browse through its course-id sources.',
        'Patterns — cards keyed by tag id show in the Pattern / Cheat panels of problems with that tag.',
        'Library order — pin up to 100 problems to lead the Library’s Recommended sort.',
        'Tech skills — the /learn/tech catalog; the first save makes the database authoritative.',
      ],
      note: 'Edits reach learners on their next refresh. View access inspects every record; create, edit and delete follow their action grants, and Library order saves through Site Config edit.',
    },
  },
  {
    id: 'memory',
    label: 'Memory',
    icon: ImagesIcon,
    info: {
      summary:
        'Visual memory content: the Scene Book scenes for each problem, the problem memory rooms, and the dated memory-language review.',
      points: [
        'Publish, unpublish, reorder and pick the default scene for a problem.',
        'Review room drafts, place their dots, and set each room’s publish status.',
        'Download the private Problem Memory Rooms book (owner or a content-granted admin).',
      ],
      note: 'Every scene and room write is audited. Publishing or unpublishing a scene needs full admin; room edits need Content Studio edit.',
    },
  },
  {
    id: 'quality',
    label: 'Quality',
    icon: GaugeCircleIcon,
    info: {
      summary:
        'Is the catalog teachable? Release readiness for each course, educator coaching, and outcome audits computed from real learner attempts.',
      points: [
        'Course health — find courses missing a lesson, practice, assessment or valid prerequisites.',
        'Coaching — learners who shared progress with you, their assignments and private notes.',
        'Content QA — difficulty-model calibration and the prerequisite-graph audit.',
      ],
      note: 'Course health is open to every Content Studio viewer; Coaching and Content QA need Content Studio edit.',
    },
  },
  { id: 'plans', label: 'Plan templates', icon: BookMarkedIcon, info: PLANS_INFO },
];

export const ACCESS_PAGE_TAB: AdminTabOption<ContentPageTab> = {
  id: 'access',
  label: 'Free access',
  icon: GiftIcon,
  info: {
    summary:
      'Which content needs Pro, and the fixed Free Practice v1 policy that decides what guests and free accounts can open.',
    points: [
      'Pro paywalls — mark courses and problems Pro (platform admin, audited with a reason).',
      'Category rules — inspect the v1 category rules and how many placements they cover.',
      'Free Practice — the ordered curated set and the guest window.',
      'Catalog membership — search the catalog to see which problems the set holds.',
    ],
    note: 'v1 is frozen with the public preview contract, so the API reports editable: false. Reading it needs Content Studio view or Site Config manage.',
  },
};

export const MEMORY_TABS: readonly AdminTabOption<MemoryTab>[] = [
  {
    id: 'scenes',
    label: 'Scene Book',
    icon: ImagesIcon,
    info: {
      summary:
        'Every problem’s memory scenes as learners see them in the Scene Book, with totals for published and unpublished scenes.',
      points: [
        'Filter by topic or to problems that hold an unpublished scene.',
        'Add or edit a scene — title, story, art and motifs — in the scene editor.',
        'Drag published scenes to set their order and star the default one.',
        'Publish or unpublish with an optional note that lands in the audit log.',
      ],
      note: 'Unpublishing a problem’s last published scene takes that problem out of the Scene Book until one is published again. Publishing needs full admin.',
    },
  },
  {
    id: 'rooms',
    label: 'Memory rooms',
    icon: DoorOpenIcon,
    info: {
      summary:
        'The memory rooms behind each problem: their override drafts, dot placements and publish status.',
      points: [
        'Search by problem and filter by topic or publish status.',
        'Edit a room’s overrides, place its dots, then save or discard the draft.',
        'Reset a problem’s rooms to their authored defaults.',
        'Download the private Problem Memory Rooms book when your grant allows it.',
      ],
      note: 'Rooms are published by default; review or unpublish withholds a room from learners. Changes need Content Studio edit.',
    },
  },
  {
    id: 'language',
    label: 'Language review',
    icon: BookMarkedIcon,
    info: {
      summary:
        'The 2026-10-24 memory-language review: test rooms and character identities, each with its numbered versions and the documents behind them.',
      points: [
        'Step through each entry’s versions and open the full-size image.',
        'Open the review documents and room specs it references.',
      ],
      note: 'A read-only review package served from the API; nothing here changes learner content.',
    },
  },
  {
    id: 'articles',
    label: 'Articles Studio',
    icon: BookMarkedIcon,
    info: {
      summary:
        'Research-backed articles and Memory Room routes in Articles Studio (/learn/articles), authored with the rich Block Editor.',
      points: [
        'Browse all catalog and custom draft articles across series.',
        'Create new articles or edit existing ones with Block Editor blocks and Memory Room stops.',
        'Preview in the live Article Reader and export Markdown or Catalog JSON bundles.',
      ],
      note: 'Custom drafts persist immediately in Articles Studio and can be exported to content/articles/ for static catalog builds.',
    },
  },
];

export const QUALITY_TABS: readonly AdminTabOption<QualityTab>[] = [
  {
    id: 'health',
    label: 'Course health',
    icon: GraduationCapIcon,
    info: {
      summary:
        'Release readiness for every unarchived course, checked against the learning contract: a foundation lesson, curated practice, an assessment, objectives, skills and valid prerequisites.',
      points: [
        'Read each course’s status and click a row for its full issue list.',
        'Publish every required item still in draft in one batch, prerequisites first.',
      ],
      note: 'Computed in the browser from the admin catalog read. A prerequisite cycle blocks the batch before anything is published; bulk publish needs Content Studio edit.',
    },
  },
  {
    id: 'coaching',
    label: 'Coaching',
    icon: UsersRoundIcon,
    info: {
      summary:
        'Learners who granted you coaching access, with only the scopes each one chose to share.',
      points: [
        'Pick a learner to see their shared evidence, weak skills and timeline.',
        'Add assignments and move them between assigned and in progress.',
        'Keep private coaching notes; delete a note for good.',
      ],
      note: 'Completed and cancelled assignments belong to the learner. Source code, mistakes, personal notes and reflections never leave the learner’s account.',
    },
  },
  {
    id: 'qa',
    label: 'Content QA',
    icon: GaugeCircleIcon,
    info: {
      summary:
        'Two audits from real attempts: how well the difficulty model’s predictions match outcomes, and whether each authored prerequisite actually helps.',
      points: [
        'Calibration — a band with a large gap means learners perform differently from the prediction.',
        'Prerequisite audit — weak edges add no measurable lift; suggestions are orderings that predict success.',
        'Click a row for its full numbers.',
      ],
      note: 'Calibration needs a connected difficulty model with metrics. The audit samples the last 180 days, capped at 50,000 learner-item outcomes.',
    },
  },
];

export const ACCESS_TABS: readonly AdminTabOption<AccessTab>[] = [
  {
    id: 'paywalls',
    label: 'Pro paywalls',
    icon: ShieldCheckIcon,
    info: {
      summary:
        'The course and problem premium_content paywalls: a Pro course makes every problem placed in it Pro, except the curated free set.',
      points: [
        'Switch a course or a single problem to Pro or free.',
        'Save the batch with a reason; it is one audited write with before and after.',
      ],
      note: 'The same panel as Billing Catalog → Content access. Offer-only walls are read-only here and edited in Paywalls.',
    },
  },
  {
    id: 'rules',
    label: 'Category rules',
    icon: LayoutGridIcon,
    info: {
      summary:
        'The v1 category rules — difficulties free in every course, whole free courses, per-course difficulties — and how many problem placements they cover today.',
      points: [
        'See whether the policy is active and whether signed-out access is included.',
        'Spot rules that name courses missing from the catalog.',
      ],
      note: 'Shown for inspection: v1 stores no category rules and the console cannot change them.',
    },
  },
  {
    id: 'set',
    label: 'Free Practice',
    icon: GiftIcon,
    info: {
      summary:
        'The ordered curated free set, the guest window at its head, and how many of its problems learners can actually open.',
      points: [
        'Read the policy facts: guest window, plan template, starter allowance.',
        'Find curated problems that are missing, unpublished or archived.',
      ],
      note: 'The list is frozen with the public preview contract.',
    },
  },
  {
    id: 'picker',
    label: 'Catalog membership',
    icon: ListPlusIcon,
    info: {
      summary:
        'Search the problem catalog and see which problems are part of the curated free set.',
      points: ['Filter by title or id; rows in the set are marked In set.'],
      note: 'Read-only in v1: membership cannot be changed from the console.',
    },
  },
];
