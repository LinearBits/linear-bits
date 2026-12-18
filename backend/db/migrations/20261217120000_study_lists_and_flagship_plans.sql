-- Migration: 20261217120000_study_lists_and_flagship_plans.sql
--
-- 1. User-curated custom study lists (public.learner_study_lists & public.learner_study_list_items):
--    Free for all signed-in learners so they can organize personal problem playlists,
--    revision queues, and interview prep collections independently of frozen plan templates.
-- 2. Flagship interview sheets (linearbits-75 Core 75 & linearbits-150 Interview 150)
--    seeded into public.plan_templates and public.plan_template_items.

-- ── 1. Learner Custom Study Lists ────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.learner_study_lists (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    title text NOT NULL,
    description text NOT NULL DEFAULT '',
    color text NOT NULL DEFAULT 'blue',
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    CONSTRAINT learner_study_lists_title_check CHECK (char_length(btrim(title)) BETWEEN 1 AND 80),
    CONSTRAINT learner_study_lists_description_check CHECK (char_length(description) <= 400),
    CONSTRAINT learner_study_lists_color_check CHECK (color IN ('blue', 'emerald', 'amber', 'rose', 'violet', 'slate'))
);

CREATE INDEX IF NOT EXISTS learner_study_lists_profile_updated_idx
    ON public.learner_study_lists (profile_id, updated_at DESC);

COMMENT ON TABLE public.learner_study_lists IS
  'Personal user-curated problem lists (LeetCode-style playlists and revision queues) available to all signed-in learners.';

CREATE TABLE IF NOT EXISTS public.learner_study_list_items (
    list_id uuid NOT NULL REFERENCES public.learner_study_lists(id) ON DELETE CASCADE,
    item_id text NOT NULL,
    "position" integer NOT NULL DEFAULT 0,
    added_at timestamp with time zone NOT NULL DEFAULT now(),
    PRIMARY KEY (list_id, item_id),
    CONSTRAINT learner_study_list_items_item_id_check CHECK (length(btrim(item_id)) BETWEEN 1 AND 200),
    CONSTRAINT learner_study_list_items_position_check CHECK ("position" >= 0)
);

CREATE INDEX IF NOT EXISTS learner_study_list_items_list_position_idx
    ON public.learner_study_list_items (list_id, "position", added_at);

COMMENT ON TABLE public.learner_study_list_items IS
  'Ordered problem items belonging to a learner custom study list.';

-- ── 2. Flagship Curated Plan Templates (Core 75 & Interview 150) ─────────────

INSERT INTO public.plan_templates (id, title, tagline, icon, accent, target_minutes, sort_order, published_at, created_at, updated_at, is_free_set, archived_at, version) VALUES ('linearbits-75', 'Core 75', '75 high-signal problems across 19 topics covering every essential coding interview pattern.', 'Compass', NULL, 2250, -5, '2026-12-17 12:00:00+00', '2026-12-17 12:00:00+00', '2026-12-17 12:00:00+00', false, NULL, 1) ON CONFLICT DO NOTHING;
INSERT INTO public.plan_templates (id, title, tagline, icon, accent, target_minutes, sort_order, published_at, created_at, updated_at, is_free_set, archived_at, version) VALUES ('linearbits-150', 'Interview 150', '150-problem complete interview roadmap extending Core 75 into deep graphs, DP, trees, and design.', 'Layers', NULL, 4800, -4, '2026-12-17 12:00:00+00', '2026-12-17 12:00:00+00', '2026-12-17 12:00:00+00', false, NULL, 1) ON CONFLICT DO NOTHING;

INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'prep-arrays-two-sum', 0, '8353e6ee-f739-51f2-aa4c-cc26a81fe108') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'prep-strings-is-anagram', 1, 'dfa33206-9f8e-5072-9011-6de319f98400') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'prep-strings-group-anagrams', 2, '8f201529-5607-54a1-8103-fcaaa72c9525') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'prep-hash-maps-find-top-k-frequent-elements', 3, 'd9bd12db-77e7-5aa1-aeee-f41041d2c4b2') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'prep-arrays-self-exclude-product', 4, '2a8306ea-bba0-5bcf-bd8d-dad4e4cc59bc') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'prep-arrays-find-majority-element', 5, 'd5cfc8f8-5af0-590e-92f8-e3142533ad2a') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'prep-arrays-find-duplicate-number', 6, 'edb7f1fd-e792-5baa-a9ee-31763927d646') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'prep-arrays-max-product-of-subarray', 7, '602436fc-d6d3-5ee8-951f-6bef61dbc5f4') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'prep-arrays-next-permutation', 8, '75ee41a6-87a8-5100-a494-0e78bce88fe7') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'prep-arrays-rotate-array', 9, 'ef16499e-2d54-56f6-b195-f7eadbd00ce1') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'valid-palindrome-core', 10, '2b4f3a41-c14a-5269-a433-5052d96724ef') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'two-sum-sorted', 11, 'aa27b76a-7e04-5aee-ab27-e957941e4ae0') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'three-sum-core', 12, '0194025b-6091-5f69-9764-516677f5c324') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'prep-arrays-trap-most-water', 13, 'd2c6234d-35db-548d-a64b-0896d9c13032') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'prep-arrays-trap-rain-water', 14, '75bd7f9a-a80e-5ddb-9b06-b237e35f4aff') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'prep-strings-longest-palindromic-substring', 15, '008fddff-472d-5027-9962-5835574d4b4c') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'prep-arrays-max-profit-selling-stocks', 16, '0133372a-8efb-5e92-8e26-05d2a63db2cf') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'longest-substring', 17, 'f23f5dcb-fec8-5a08-a549-b7da4e34247c') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'prep-strings-shortest-subarray-contains-all', 18, '44a9f72d-2943-53d3-b7d7-ddc22d3ab921') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'minimum-window-substring-core', 19, '56e6738a-5b0b-5eb1-8d78-fc2153386583') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'prep-stacks-queues-find-max-in-sliding-window', 20, 'e23bbbd4-63e7-5a41-8168-82b05e9e4d54') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'validate-parentheses-core', 21, '328457c8-b185-562d-94fe-06f48495d5f9') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'prep-stacks-queues-implement-stack-with-min', 22, '833f0196-c04f-5519-882e-c6a104fc3bb1') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'prep-stacks-queues-decode-string', 23, 'ba5334a6-4cc2-5e31-9737-701349cae046') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'prep-stacks-queues-simplify-path', 24, '31cd7af7-3abc-5068-a7be-f0edfb7bd229') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'prep-arrays-max-rectangle-in-histogram', 25, 'ff39c72b-3ac7-5a11-9bf4-561c526c0d7e') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'binary-search', 26, '3b4968d7-17b3-56ee-a0f2-abf222fd51ee') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'sorted-matrix-search-core', 27, '15219ba9-1da3-5d1b-bf2d-ca25778a540a') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'imp-46-search-in-rotated-sorted-array', 28, '665d7ea9-e91e-5e51-985c-a22123b2ecbe') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'imp-53-find-first-and-last-position-of-element-in-sorte', 29, 'e692a06e-c909-5ab1-a097-6e7a42a3f956') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'imp-54-find-peak-element', 30, '5f4f5883-9492-5603-8b9c-d8db36722e16') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'imp-47-maximum-length-of-ribbon-cut', 31, '1b44e932-ffec-531c-9cbb-b918acf7a3cd') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'reverse-linked-list', 32, '40bfe2e3-4bcb-51ba-8a7c-1394e1c98df6') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'prep-linked-lists-merge-two-sorted-lists', 33, '4d5a4378-d154-53c1-ab14-d924de1468fc') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'linked-list-cycle', 34, '1f3da44d-254d-5416-aa0a-83d1ed15bff5') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'prep-linked-lists-detect-loop', 35, '9feac4e5-c3c7-5595-858c-c0cb395bece2') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'prep-linked-lists-add-two-numbers', 36, '6e84d067-fba4-524e-b4d8-fac95036ec13') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'prep-linked-lists-copy-list-with-random-pointer', 37, 'c239e436-7a1a-58a3-90a5-f152b023aea1') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'prep-linked-lists-merge-k-sorted-lists', 38, '25380b57-3384-56b8-ae08-4ffe02df464c') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'prep-trees-flip-tree', 39, '53c88fa0-40b8-59be-a6bb-2aae52410a6b') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'prep-trees-get-height', 40, 'bffdd000-d458-5bef-98b4-ea750d70eaef') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'prep-trees-get-diameter', 41, '8dc9b900-e6eb-5b72-982f-cd032609d73f') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'prep-trees-is-symmetric', 42, 'cf665c0e-075d-54f8-be13-990e2685797c') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'prep-trees-level-order', 43, '2f5acd23-f0f9-52d5-9199-d87f6b866ee5') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'prep-trees-binary-tree-right-side-view', 44, 'bab1c69a-2ad5-50bc-ae4c-920568fb42e6') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'prep-trees-is-bst', 45, '77741588-b5bb-5e97-9268-c3614c151172') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'prep-trees-lowest-common-ancestor-of-a-binary-tree', 46, 'f58337ff-a14b-5ff0-a1ce-6ec405d277cb') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'prep-trees-binary-tree-maximum-path-sum', 47, 'a17aad30-8171-53a0-8ed9-bf2c210f8e8e') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'trie-methods-core', 48, '1fd119bb-b9ee-57be-8eb1-25d7b85be561') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'imp-45-word-search-ii', 49, '984d1b13-8186-59ec-96d9-fa2e07aacb68') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'imp-49-kth-largest-element-in-an-array', 50, '1cb07356-173a-5c81-95a3-ddc26a7ab870') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'prep-design-find-median-from-data-stream', 51, 'c3223d80-6eda-5b93-a44b-976ad01c2a9e') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'subsets', 52, '95f552eb-d103-5c22-adef-6daaa0c25e91') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'imp-41-permutations', 53, '41b271d2-3425-5b10-aac7-e4caabbdb876') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'imp-29-combination-sum-ii', 54, 'baf85a09-2811-53e1-995c-e3a843dd7d94') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'imp-44-word-search', 55, '2a2983d2-b3a6-53aa-90d4-9d79bf07d631') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'n-queens', 56, '5a265d76-832c-5b08-baa2-5911b1924423') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'number-of-islands', 57, 'ffc9f482-b854-536c-8a37-ad24005bf496') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'imp-0-02-clone-graph', 58, '2219131c-61ff-5caf-b9fa-b914c34d27a2') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'course-schedule', 59, '4fc6493c-aafd-57c6-8404-86daf161db58') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'is-bipartite', 60, '98146f2e-4e4c-594b-8fb7-59ef2e202b22') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'union-find', 61, '95c27a99-7b02-58f8-8c65-1bc525940428') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'dijkstra', 62, 'b28dad64-ac35-5f10-bd99-53a78fc881af') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'imp-2-alien-dictionary', 63, '156afe21-49a7-54a5-a615-0a875f303b7b') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'climbing-stairs', 64, '14dd6d07-8e74-527d-b974-8479e7412187') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'imp-78-decode-ways', 65, '5652a548-ee9f-5b81-99d5-b4740ee720fd') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'imp-59-coin-change', 66, 'b74d9f4b-1ea2-576d-a551-8c72927cb0d9') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'prep-strings-word-break', 67, '659e42f2-fa74-586b-8b02-8947cb420c11') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'imp-66-longest-increasing-subsequence', 68, '4f31de66-2875-5314-83de-63672a37ec47') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'imp-65-longest-common-subsequence', 69, '31cc4620-abaf-563c-a868-eabec859b326') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'edit-distance', 70, '4cd35088-771b-5069-9e87-ef4ea7015246') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'prep-arrays-jump-game', 71, '341451d3-0d68-5e53-91fc-3808fcf44eb2') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'merge-intervals-core', 72, '723cd695-8cd6-597c-a959-b8a569203eb2') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'subarray-sum-k-core', 73, '4a415b4f-dc6a-5f7f-8946-40a28ffcb157') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-75', 'lru-cache-core', 74, 'a65efe09-cbab-57a7-820f-a1b918ca9eb2') ON CONFLICT DO NOTHING;

INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-arrays-two-sum', 0, '0cb6a0b5-ec2e-5029-bbe0-877dbd85d7bb') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-strings-is-anagram', 1, 'f66acfd6-a26e-50ae-9382-1804bbd99158') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-strings-group-anagrams', 2, 'dca6819d-a809-5f52-bb4c-33d86300e1e1') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-hash-maps-find-top-k-frequent-elements', 3, '67978754-bfbd-5817-8212-63fe7b11a6f0') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-arrays-self-exclude-product', 4, 'aa3ee379-46d5-5fb1-980d-a102a3c107c0') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-arrays-find-majority-element', 5, '5aa887e3-e5b9-5fb8-aa03-bf7ab18282ee') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-arrays-find-duplicate-number', 6, '9bf4582e-2999-507f-a4e6-09a90365133f') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-arrays-max-product-of-subarray', 7, '749305fe-6c50-5707-a753-e1463a142e75') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-arrays-next-permutation', 8, '45545792-246e-51e7-b8c7-21fc8f58b1e1') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-arrays-rotate-array', 9, '4a437e9e-42ca-5602-9799-19e0fc920778') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'valid-palindrome-core', 10, 'f1921dbb-f1a4-5a20-b2d7-0fa5b4b1cd1e') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'two-sum-sorted', 11, '8b264037-849c-5929-9685-a88e8cee625f') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'three-sum-core', 12, 'c237963b-92e1-534b-a235-5167469d2c70') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-arrays-trap-most-water', 13, 'fb51db96-4e8e-5174-8478-d833ea60e5c1') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-arrays-trap-rain-water', 14, 'e007c948-45ac-57ee-b3e2-d3f8ef4a8b62') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-strings-longest-palindromic-substring', 15, '4ece1c11-d8a5-5531-9a8a-714aed5f894f') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-arrays-max-profit-selling-stocks', 16, '4d670c77-ac07-50cb-9156-16fdc217041a') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'longest-substring', 17, '394e5653-c66e-5d9a-9fb5-15c24b0de259') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-strings-shortest-subarray-contains-all', 18, '69b49732-5e64-593e-a4f5-c3c15b7be52c') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'minimum-window-substring-core', 19, '7ea0311e-3af0-58c7-b9b2-d897d2f38a84') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-stacks-queues-find-max-in-sliding-window', 20, '63977b43-532f-5ea7-9d3b-c4a82b427724') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'validate-parentheses-core', 21, '21dfe49b-7a25-5aee-b5e1-7f94a495fa20') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-stacks-queues-implement-stack-with-min', 22, 'c3129717-02a6-5f72-9c5d-52e3fecbcb9b') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-stacks-queues-decode-string', 23, 'f84e1409-787f-5cbc-b6f9-d649d507d15a') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-stacks-queues-simplify-path', 24, 'a64038c5-e91d-57df-8bef-bbe638380691') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-arrays-max-rectangle-in-histogram', 25, 'e5b03ca2-2428-5af5-8386-818aee46b6f6') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'binary-search', 26, 'eff5fa19-6977-5df0-8456-5cfda1e9c234') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'sorted-matrix-search-core', 27, '15db990c-59df-54fd-8925-fbc306d76410') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'imp-46-search-in-rotated-sorted-array', 28, '7a8a2c50-7a54-5c9d-8c48-f599aa8a3a47') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'imp-53-find-first-and-last-position-of-element-in-sorte', 29, '55e224a9-112e-574e-b30b-b624d2a08ac9') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'imp-54-find-peak-element', 30, 'edb19a43-ce56-5604-bc51-4bbd31fade78') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'imp-47-maximum-length-of-ribbon-cut', 31, 'd2647f97-a190-5e30-a1fa-e80e80e5f5de') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'reverse-linked-list', 32, 'a12dff20-e9cc-540f-8bcf-4793cbce1e9d') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-linked-lists-merge-two-sorted-lists', 33, 'b541afac-ae9d-52d9-bdb3-df19c97a77cf') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'linked-list-cycle', 34, '8c2f12a2-eb48-5328-86a3-7883d82be85c') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-linked-lists-detect-loop', 35, '75dfaf1b-8607-5406-a9d8-2ee5e01128a5') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-linked-lists-add-two-numbers', 36, '7217bd31-efc7-5d50-b82b-056d6296ee39') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-linked-lists-copy-list-with-random-pointer', 37, '3b93d6cb-839b-5e0d-bd42-3b39c49c8c09') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-linked-lists-merge-k-sorted-lists', 38, '1a248974-ffc3-5079-bb76-a3aa1b4f53a4') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-trees-flip-tree', 39, 'a7316438-359a-5093-a0ae-34347f2af3a6') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-trees-get-height', 40, '3d27c42b-f5dc-5176-9c0b-ab468e89729e') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-trees-get-diameter', 41, 'a1a787f0-d9bd-5a1a-98c2-6115c84febc5') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-trees-is-symmetric', 42, 'cbad398e-3800-5d62-9b1c-a155b6391504') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-trees-level-order', 43, 'f579bae9-5134-5fa4-83aa-953c1cd0d913') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-trees-binary-tree-right-side-view', 44, '98604d96-98bf-545e-83d1-922ca5819171') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-trees-is-bst', 45, 'dc8121c0-02f6-5085-905d-fe5b3ab18e28') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-trees-lowest-common-ancestor-of-a-binary-tree', 46, '7406e645-5e8e-58ad-939b-a0313450b384') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-trees-binary-tree-maximum-path-sum', 47, 'a2cb6b80-d592-58e6-9576-c68ede3c6a71') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'trie-methods-core', 48, 'f5ff1a4b-3655-54b1-943b-894ef487d989') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'imp-45-word-search-ii', 49, '8e365124-ff4a-5efc-bce5-dc2aed8dad0b') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'imp-49-kth-largest-element-in-an-array', 50, '5ee02bf4-fb88-58da-ad0f-0205c57effba') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-design-find-median-from-data-stream', 51, '3ea7c9e0-5cde-5eeb-91dc-bbf6ece6280f') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'subsets', 52, 'e1efdc02-0008-5984-9ba9-3c44afe551d5') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'imp-41-permutations', 53, '4e6fe5da-5647-5663-89a9-ad9b2961df91') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'imp-29-combination-sum-ii', 54, '826a06e8-84fc-5562-85b7-a24ac0260216') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'imp-44-word-search', 55, '3ab83abd-0cf9-5b8b-917c-632d4ba8f279') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'n-queens', 56, '9d863201-30d6-5d76-8c6b-4fdf7df58c71') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'number-of-islands', 57, 'c71fea74-bbb1-56cc-93a3-8bebb6090c90') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'imp-0-02-clone-graph', 58, '40fc4f5c-3ef5-5561-8228-f7df0dcfc1f8') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'course-schedule', 59, '3790fd63-84aa-5792-a5d9-76d9ffb719b0') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'is-bipartite', 60, '16887383-ed66-593e-8c24-1acd251c088f') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'union-find', 61, 'be618c00-6a1d-5e6a-a683-e5b47375925e') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'dijkstra', 62, '2f06e975-d164-53db-bd1e-e2b6cfe4c56e') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'imp-2-alien-dictionary', 63, '26a36d8a-81c4-566a-be1c-a41c21133975') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'climbing-stairs', 64, '46b888cc-fbdb-5332-880c-238a1a82ad75') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'imp-78-decode-ways', 65, '78c7b5b2-57ab-5fef-b7d9-5ef04d1c4de1') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'imp-59-coin-change', 66, '5ce6bdee-d18a-5434-b42a-6085f1bb39ab') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-strings-word-break', 67, '8a9bea7a-2806-5d35-beb0-50d76aa4c36d') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'imp-66-longest-increasing-subsequence', 68, '8e1fff94-1ca6-5464-b66c-8526f4f5e802') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'imp-65-longest-common-subsequence', 69, 'a03b0359-e5c3-5226-8a71-2fb42c355e03') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'edit-distance', 70, 'c2a87cd6-3385-5037-bbe9-70e243ba7a2f') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-arrays-jump-game', 71, 'b984afec-11c8-5940-aae0-c6d3a33d85f1') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'merge-intervals-core', 72, 'cacb651b-d9a0-5c32-929f-d570fb32ef5b') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'subarray-sum-k-core', 73, '812a3ed3-4011-559c-b00a-0cd200623b2e') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'lru-cache-core', 74, '2b95e3ac-9332-5818-9217-4cece9e79a49') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'frequency-counts-core', 75, 'aecb4519-5bba-5d96-9274-56fd72ff336a') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-arrays-merge-two-sorted-arrays', 76, 'cd2577e9-d207-57a7-bb87-f83b094b1010') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'max-subarray-sum-k', 77, '8774d3f5-4185-51cb-a6f6-6e6c2805a267') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-arrays-task-scheduler', 78, '6887bfec-4752-536e-80e6-18779db82ba4') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-strings-is-isomorphic', 79, '615e90d1-bad8-514c-b53d-dd8ef6181f47') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-strings-find-first-unique-character', 80, '156a9533-e006-5511-8a85-ea0605e9947a') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-strings-longest-common-prefix', 81, '95693c9e-7202-5f3b-9951-caabfb07d189') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-strings-reverse-words-in-a-string', 82, '28e7332e-5d82-51d8-a541-0f48a7f4fc08') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-strings-rotate-string', 83, '1971490e-c47c-5542-b82b-56933a6211b2') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-strings-custom-sort-string', 84, '70bf6a57-3533-5faf-aed0-faef7c65ef16') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-strings-group-shifted-strings', 85, '50956e21-3e29-5d78-9e28-cb30da1bb7c8') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-strings-text-justification', 86, 'aa551bc7-ab17-53c3-a696-e23e9b3f2076') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-strings-find-anagram-substring-indices', 87, '7033765d-beae-5aa9-95da-a76a574b5ff7') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-strings-find-repeated-substrings-size-k', 88, '2ff1aabc-020b-50ba-8ee3-ebfc29be4a53') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-prefix-sum-continuous-subarray-sum', 89, '824e8432-ee13-5923-b322-a41917812bb5') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-prefix-sum-array-manipulation', 90, 'a62b92a7-dbfa-522c-9438-7883394af3bc') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-design-random-pick-with-weight', 91, '1961f798-d10a-51a5-a263-06e41cdb648c') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-stacks-queues-basic-calculator', 92, 'fbc226c9-4df5-5e98-bb8a-23cbcc24e917') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-stacks-queues-buildings-with-an-ocean-view', 93, 'e372691a-25e9-501a-9a80-a0e014f2ebb0') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-stacks-queues-implement-queue-with-max', 94, '7254d775-5dcb-5041-9bf6-83f2d3ab0637') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-stacks-queues-find-moving-average-in-sliding', 95, 'a4ff025c-baea-5ee7-84b0-fadb0bbba6cd') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'merge-sort', 96, 'e7ebb2da-35cd-5553-a714-674a054ceb19') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'quick-sort', 97, '7bd1790d-e605-5db2-9b2b-62119e394a05') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-sorting-max-chunks-to-make-sorted-ii', 98, '41450d86-6238-529a-b1e7-299e5bc2067e') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'imp-56-squares-of-a-sorted-array', 99, '674f2651-5fc7-5366-adef-d7194ce14715') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'imp-52-missing-number', 100, 'c79faf01-aaeb-5c07-b0ad-50ffc982ff55') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'imp-48-find-smallest-letter-greater-than-target', 101, 'aae1fe60-a88e-51f8-a7c6-6c9d27460670') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'imp-55-leftmost-column-with-at-least-a-one', 102, '99a9e3ee-7610-5720-a3bb-86703f1b4ca1') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-matrices-print-matrix-in-spiral-order', 103, '64cf661d-39a6-5bd4-ba20-2126c0e5bbd9') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-matrices-search-a-2d-matrix-ii', 104, 'cac9e6f6-fef1-5840-a551-ba211799c15a') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-matrices-rotate-matrix-by-90-degrees', 105, 'c4150ccb-f1d0-5a2f-b95c-2ba689f2208c') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-matrices-longest-increasing-path', 106, 'ebdc3667-25ee-5493-97e5-93ee5be57eb9') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-linked-lists-reverse-nodes-in-k-group', 107, '84ca90f8-f320-583d-883f-269fe32d80e0') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-linked-lists-insert-into-a-sorted-circular-linked-list', 108, '6c187b68-798c-5ff2-adcf-f37e7e8341c8') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-linked-lists-find-intersection-of-two-lists', 109, '23ce70e1-3db7-5df6-a26c-be9835e11d9e') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'tree-traversals', 110, '9be86f60-7164-542c-a970-c9b23ac74fd1') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-trees-binary-search-tree-iterator', 111, 'a14e96da-d881-5606-a5d8-2c7f8b0b2f56') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-trees-binary-tree-vertical-order-traversal', 112, 'd78fdc1f-c367-5421-adc8-dfd9bc808943') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-trees-binary-tree-zigzag-level-order-traversal', 113, 'eff77926-0e16-565c-b858-a490c7b0bc03') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-trees-serialize-and-deserialize', 114, 'd7fcc26e-5a96-5a51-8df8-9a7d3534f50c') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-trees-lowest-common-ancestor-of-a-binary-tree-iii', 115, '4864d4bd-15a5-5d4a-b0c5-9fe74fd8e39f') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-trees-path-sum-to-k', 116, '93395cd9-4cb3-59fd-a29e-67f50aff1caa') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-design-dictionary-and-spell', 117, '0b224f9d-c8cc-5ff1-9505-72b89763c596') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'heap-operations', 118, 'c4666d88-179f-5034-84d0-1a75cae09765') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-design-meeting-rooms-iii', 119, '8fc79ead-29ef-5870-8398-5c2eef78a86d') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'imp-34-generate-parentheses', 120, '71c58c8e-e822-55d9-992f-9c72c0614213') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'imp-36-letter-combinations-of-a-phone-number', 121, '26ec8159-6944-5233-95a0-9d4307389e58') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'imp-27-combinations', 122, 'a8347a98-9664-51b8-9766-7224f1e38173') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'imp-40-restore-ip-addresses', 123, 'fb528654-e704-5462-81b4-d33c7b8e7917') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'imp-31-expression-add-operators', 124, '7afc9cdf-295a-5a5a-ae4b-3d8678bcc740') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'imp-0-01-bfs-shortest-reach', 125, '3ce699cf-2e16-5e5e-a672-d6ed1d52fc63') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'topological-sort', 126, '7fefa509-577a-5390-ab30-cb8e8b7cc05c') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'imp-10-word-ladder', 127, '6b2ca386-9495-5e25-8339-f87dc4ca0817') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'imp-12-shortest-path-in-binary-matrix', 128, '232fd0d2-b85c-514f-8b91-4a84cf66cc68') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'imp-15-find-all-possible-recipes-from-given-supplies', 129, 'ab3bd4fb-15c6-58cd-b9e8-fafa8d7b9e6a') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'imp-14-the-earliest-moment-when-everyone-become-friends', 130, 'ee41fabf-38cd-531e-ba18-cdb0ac9516f9') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'imp-5-swim-in-rising-water', 131, 'fec88aef-af5a-5a70-9dab-dd8bea3eb82c') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'imp-25-critical-connections-in-a-network', 132, 'fee0891d-1019-5fe6-b9e6-90625696ec61') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'imp-11-shortest-path-in-a-grid-with-obstacles-eliminati', 133, '096b0a25-6ab0-5214-8ca8-6ca5c1716834') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'imp-60-coin-change-ii', 134, 'bce2e50b-b325-529f-973c-dfc462ae016c') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'imp-63-0-1-knapsack', 135, '26ea44b9-cbc4-5a3c-bc12-361157e63de9') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'imp-64-perfect-squares', 136, 'd9dfa322-8a60-597a-94da-8c241e4a81dd') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'imp-67-longest-palindromic-subsequence', 137, 'c0f33d13-7867-515a-b951-88fd0474acfe') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'imp-77-unique-paths', 138, '5198989e-ecdd-5258-9b96-501a5841d36a') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'imp-74-minimum-path-sum', 139, 'e88bb7c7-20c2-5e84-bcc7-f9f1344d673e') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'imp-71-maximal-square', 140, 'be673222-4ead-5eeb-b5de-b77c20f993b3') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'imp-76-distinct-subsequences', 141, '347b78ce-da59-577c-af90-86fb5d4a1b13') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'imp-82-regular-expression-matching', 142, '22cc4062-ee97-5295-8ef1-a7d0cb4c4bde') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'interval-scheduling', 143, '7bf382ab-e53f-5d6d-a45c-9af328ccf710') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-intervals-insert-interval', 144, 'd5f6257d-7e49-5486-8bb1-63a011533511') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-intervals-meeting-rooms-ii', 145, '73b5be34-0aaa-5fa3-b5a3-7777057fd818') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-intervals-draw-skyline', 146, '876ebe5a-4df2-5736-8739-369e60c61ffc') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'powx-n-core', 147, '81845c60-83c2-5d4c-aba9-5c03506a41a6') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-math-k-closest-points-to-origin', 148, 'd2d8646b-6cd1-591c-9b51-83db1403706f') ON CONFLICT DO NOTHING;
INSERT INTO public.plan_template_items (template_id, item_id, "position", id) VALUES ('linearbits-150', 'prep-design-insert-delete-getrandom-o1', 149, 'e126460a-0719-56b3-954f-e57ba8377943') ON CONFLICT DO NOTHING;
