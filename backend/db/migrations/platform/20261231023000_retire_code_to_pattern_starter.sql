-- Update the default pattern-similarity product update starter after retiring
-- Code to Pattern (#189). Guarded on the legacy URL so operator edits stay untouched.

UPDATE platform.admin_product_update_starters
SET body = 'Hi there,

Interviewers love disguising the same pointer skeleton inside four different stories. If you study problems in isolation, **every disguise feels like a brand-new problem.**

Use the **Two Sum II** Memory Room to compare its pointer pattern with these four problems:

- **Container With Most Water** (`Shared code shape`) — same inward clamp, greedy min-height drop.
- **Valid Palindrome** (`Same family`) — same opposing pointers checking mirror symmetry.
- **3Sum** (`Same technique`) — fix one anchor, run the exact same sorted squeeze.
- **Reverse Words in a String** (`Same family`) — twin cursors marching from both ends.

Walk through the Two Sum II room:
{{APP_URL}}/learn/memory/rooms?utm_source=email&utm_medium=email&utm_campaign=product_update#p/two-sum-sorted

— Dex · The LinearBits team'
WHERE id = 'pattern-similarity'
  AND position('/learn/memory/code-to-pattern' in body) > 0;
