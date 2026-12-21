-- Migration: 20261221160000_admin_product_update_starters.sql
--
-- Moves product-update campaign starter templates from a hardcoded client array
-- into Postgres with {{APP_URL}} placeholders resolved dynamically per deploy.
-- Also widens admin_platform_report_recipients_check to match runtimeconfig's
-- operator-configurable platformReportMaxRecipients ceiling (200).

CREATE TABLE IF NOT EXISTS public.admin_product_update_starters (
    id text PRIMARY KEY,
    label text NOT NULL,
    badge text NOT NULL,
    subject text NOT NULL,
    body text NOT NULL,
    sort_order integer NOT NULL DEFAULT 100,
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    CONSTRAINT admin_product_update_starters_id_check CHECK (id ~ '^[a-z0-9][a-z0-9_-]{0,79}$'),
    CONSTRAINT admin_product_update_starters_label_check CHECK (length(btrim(label)) BETWEEN 1 AND 80),
    CONSTRAINT admin_product_update_starters_badge_check CHECK (length(btrim(badge)) BETWEEN 1 AND 40),
    CONSTRAINT admin_product_update_starters_subject_check CHECK (
        length(btrim(subject)) BETWEEN 1 AND 240
        AND position(chr(13) IN subject) = 0
        AND position(chr(10) IN subject) = 0
    ),
    CONSTRAINT admin_product_update_starters_body_check CHECK (length(btrim(body)) BETWEEN 10 AND 8000)
);

CREATE INDEX IF NOT EXISTS admin_product_update_starters_updated_by_idx
    ON public.admin_product_update_starters (updated_by)
    WHERE updated_by IS NOT NULL;

CREATE INDEX IF NOT EXISTS admin_product_update_starters_sort_idx
    ON public.admin_product_update_starters (sort_order, id);

COMMENT ON TABLE public.admin_product_update_starters IS
  'Owner-managed starter templates for opted-in product update campaigns. Use {{APP_URL}} for portable origin links.';

ALTER TABLE public.admin_product_update_starters ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ml_readonly') THEN
        REVOKE ALL ON TABLE public.admin_product_update_starters FROM ml_readonly;
    END IF;
END
$$;

INSERT INTO public.admin_product_update_starters (id, label, badge, subject, body, sort_order)
VALUES
  (
    'interview-canvas',
    'Interview Canvas',
    'Whiteboard',
    'Practicing system design on a blank doc?',
    E'Hi there,\n\nReading about system design is easy. Drawing a distributed architecture live while an interviewer probes your bottlenecks? **That is the hard part.**\n\nMost candidates struggle not because they lack the theory, but because they rarely practice sketching trade-offs and explaining them out loud in real time.\n\nLinearBits Interview Canvas lets you simulate the pressure of a real round:\n\n- **Draw live architecture diagrams** right in your browser with zero setup.\n- **Structure your walkthrough** using interview rubrics and prompts.\n- **Pair system design and coding** inside one focused workspace.\n\nTry the Interview Canvas:\n{{APP_URL}}/interviews?utm_source=email&utm_medium=email&utm_campaign=product_update\n\n— LinearBits',
    10
  ),
  (
    'memory-rooms',
    'Memory Rooms',
    'Recall',
    'Why you blank on problems you solved last month',
    E'Hi there,\n\nYou solved dozens of problems last month. Then an interviewer tweaks two sentences in the prompt — and **your mind goes completely blank.**\n\nThat happens when you memorize code line-by-line instead of storing the **physical invariant** that makes the algorithm work.\n\nLinearBits Memory Rooms turn core patterns into vivid scenes you walk through:\n\n- **See the visual paradox first** so you understand why brute force breaks.\n- **Anchor the invariant** instead of memorizing brittle boilerplate.\n- **Navigate Big O City** to see how every pattern connects on one map.\n\nStep into a Memory Room:\n{{APP_URL}}/learn/memory?utm_source=email&utm_medium=email&utm_campaign=product_update\n\n— LinearBits',
    20
  ),
  (
    'visual-replay',
    'Visual Replay',
    'Animation',
    'Stop tracing pointers in your head',
    E'Hi there,\n\nStaring at a wall of pointer swaps (`prev`, `curr`, `next`) and trying to simulate five loop iterations mentally? **One off-by-one slip breaks the whole solution.**\n\nLinearBits Visual Replay lets you scrub through algorithms **one frame at a time** — watching every pointer, heap sift, and sliding window move live:\n\n- **Catch boundary bugs immediately** on empty and single-node edge cases.\n- **Build clear complexity intuition** you can explain calmly to an interviewer.\n- **Code right below the replay** in your browser with zero setup.\n\nStep through Reverse Linked List:\n{{APP_URL}}/learn/memory/rooms?utm_source=email&utm_medium=email&utm_campaign=product_update#p/reverse-linked-list\n\n— LinearBits',
    30
  ),
  (
    'blindspot-quiz',
    '5-Min Blindspot Quiz',
    'Dojo',
    'Find your interview blindspots in 5 minutes',
    E'Hi there,\n\nIn a 45-minute coding interview, **spending 20 minutes on the wrong pattern is game over.**\n\nYou do not need a three-hour study block to sharpen pattern recognition. **Problem Dojo** gives you fast diagnostic rounds that surface weak topics immediately:\n\n- **Spot exact pattern blindspots** instead of drilling topics you already know.\n- **Train rapid intuition** across sliding windows, heaps, trees, and graphs.\n- **Keep your momentum alive** in five focused minutes.\n\nStart a 5-minute Blindspot Quiz:\n{{APP_URL}}/learn/dojo?utm_source=email&utm_medium=email&utm_campaign=product_update\n\n— LinearBits',
    40
  ),
  (
    'interview-sprint',
    '7-Day Sprint Playbook',
    'Prep Plans',
    'Interview coming up? Run this 4-stage drill',
    E'Hi there,\n\nWhen an interview hits your calendar, grinding random problems burns your best energy. Run this focused four-stage drill on LinearBits instead:\n\n1. **Diagnose blindspots** in Problem Dojo (5 minutes).\n2. **Lock in the invariant** with a Memory Room and Visual Replay (15 minutes).\n3. **Follow a structured Prep Plan** instead of guessing what to solve next.\n4. **Rehearse out loud** on the live Interview Canvas.\n\nOpen your Prep Plan:\n{{APP_URL}}/learn/plans?utm_source=email&utm_medium=email&utm_campaign=product_update\n\n— LinearBits',
    50
  ),
  (
    'memory-room-diorama',
    'Memory Room Diorama',
    'Diorama',
    'Why Two Sum II clicks the second you see the brass clamps',
    E'Hi there,\n\nMost people memorize `left++` and `right--` for Two Sum II — and forget why it works the moment the prompt changes.\n\nInside the **Two Sum II Memory Room**, the invariant is a physical workshop scene: two brass clamps closing inward along a sorted rail of numbered tiles. **Once the sum is too large, every smaller left partner with that right end is already dead.**\n\n- **Visual Paradox:** why checking every pair wastes `O(n²)` work on a sorted rail.\n- **Constraint Question:** what single move safely eliminates an entire row or column?\n- **Invariant Rule:** shrink from the side that can no longer reach the target.\n\nWalk into the Two Sum II Room:\n{{APP_URL}}/learn/memory/rooms?utm_source=email&utm_medium=email&utm_campaign=product_update#p/two-sum-sorted\n\n— Leo · The LinearBits team',
    60
  ),
  (
    'pattern-similarity',
    'Pattern Similarity Map',
    'Similarity',
    'Solve Two Sum II once — unlock 4 interview twins',
    E'Hi there,\n\nInterviewers love disguising the same pointer skeleton inside four different stories. If you study problems in isolation, **every disguise feels like a brand-new problem.**\n\nLinearBits **Code-to-Pattern** maps your solution directly to its structural twins:\n\n- **Container With Most Water** (`Shared code shape`) — same inward clamp, greedy min-height drop.\n- **Valid Palindrome** (`Same family`) — same opposing pointers checking mirror symmetry.\n- **3Sum** (`Same technique`) — fix one anchor, run the exact same sorted squeeze.\n- **Reverse Words in a String** (`Same family`) — twin cursors marching from both ends.\n\nExplore Code-to-Pattern:\n{{APP_URL}}/learn/memory/code-to-pattern?utm_source=email&utm_medium=email&utm_campaign=product_update\n\n— Dex · The LinearBits team',
    70
  ),
  (
    'big-o-city-cast',
    'Meet Big O City Cast',
    'Characters',
    'Meet the guides living inside Big O City',
    E'Hi there,\n\nAlgorithms stick when they have a face, a workshop, and a physical rule you can picture under pressure.\n\nEvery pattern on LinearBits lives inside **Big O City** with its own handcrafted guide:\n\n- **Leo & Buffer** — Two Pointers and Sliding Windows across sorted rails and expanding frames.\n- **Dex & Bitty** — Hash Maps, Bitwise tricks, and instant `O(1)` lookup cabinets.\n- **Bruno Uno & Gigabyte** — Recursive Trees, LCA climbs, and level-by-level BFS waves.\n- **Professor Quest & Tya** — Complexity Stairs and the Dynamic Programming ledger.\n\nEnter Big O City:\n{{APP_URL}}/learn/memory?utm_source=email&utm_medium=email&utm_campaign=product_update\n\n— The LinearBits team',
    80
  ),
  (
    'career-suite',
    'Linear Job & Careers',
    'Careers',
    'From coding prep to offers — in one place',
    E'Hi there,\n\nSolving problems is only half the search. Juggling scattered job boards, rewriting résumés in separate tabs, and guessing which patterns a team tests **drains your momentum.**\n\nLinearBits connects your technical practice straight to your next role:\n\n- **Discover matched engineering roles** with saved-search alerts in Linear Job.\n- **Tailor your applications** with built-in Resume Tooling.\n- **Drill the exact patterns** those roles test using Prep Plans and Interview Canvas.\n\nExplore Linear Job:\n{{APP_URL}}/jobs?utm_source=email&utm_medium=email&utm_campaign=product_update\n\n— LinearBits',
    90
  )
ON CONFLICT (id) DO NOTHING;

DO $$
BEGIN
    IF to_regclass('public.admin_platform_report_settings') IS NOT NULL THEN
        ALTER TABLE public.admin_platform_report_settings
            DROP CONSTRAINT IF EXISTS admin_platform_report_recipients_check;
        ALTER TABLE public.admin_platform_report_settings
            ADD CONSTRAINT admin_platform_report_recipients_check
            CHECK (((cardinality(recipients) <= 200) AND ((NOT enabled) OR (cardinality(recipients) >= 1))));
    END IF;
END
$$;
