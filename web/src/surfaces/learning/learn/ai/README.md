# AI Coach

AI Coach mounts from `web/src/surfaces/learning/learn/ai/` when the `ai_coach` release flag is enabled.
The account-scoped consent preference defaults on for each verified signed-in learner when browser
storage is readable, and can be turned off independently per account; unavailable storage starts off
until that learner enables it for the session. Mounting the panel never starts a cloud request. A
learner action sends a typed mode and item ID through `web/src/platform/api/learningAi.ts`
to `POST /api/learning/ai`. The server checks the signed-in owner, published and entitled grounding,
and opt-in before generation. The ten additional study modes cover plain-language explanation, a
small worked example, invariants, edge cases, complexity, approach comparison, debugging, recall,
teach-back, and next study steps. Their instructions are server-owned in
`backend/internal/domains/learning/learning/ai_gateway.go`; all modes retain the no-complete-solution and
no-high-stakes-grading policy. Inside the deep-dive drawer, the learner may enter an optional
bounded note (up to 320 characters) that is transmitted only when an action button is clicked; coach
responses and saved guidance entries can be pinned to the collaboration board or saved to Scratch. A
validated saved answer with the same current grounding, content version, linked problem revision,
policy text, mode, prompt, hint level, and provider model can be replayed without a provider call or
`ai_requests` charge. `forceRefresh` requests a new metered answer. Shared reuse is limited to
static, zero-prompt guidance generated with the server provider after the current publication and
entitlement check; personalized and bring-your-own-key answers stay account-scoped. Concurrent
shared misses for the same content serialize through a bounded database lease. The server sends
compact mode-specific grounding and limits output tokens. GET and DELETE `/api/learning/ai/history`
expose current, account-owned answers and clear them without a cloud call; deleting an account also
erases its saved answers. In lessons, graded checkpoints, and the problem brief an "Ask AI Coach"
button opens the Coach controls in `AiCoachPopover`, where saved answers appear on demand. Signed-in
learners also get an "Open chat" handoff to the platform-wide conversational AI Coach drawer
(`AiCoachDrawer.tsx`, `Cmd/Ctrl+J`, mounted lazily via `src/shell/AiCoachDrawerHost.tsx`), backed
by PostgreSQL-persisted threads (`learn.ai_coach_threads` and `learn.ai_coach_messages`), SSE live
streaming with tool-call progress pills, JSON fallback, and explicit approval cards for write and
external MCP calls. MCP tools default on for signed-in users through a dynamic router
(`discover_mcp_tools`, resources, and prompts) covering Learn, Workspace, ERP, Jobs, Profile, and
enabled external MCP servers without truncation. Explicit requests for code or complete solutions
in chat are honored directly while preserving grading/mastery boundaries and untrusted-data
framing. LLM selection checks the dedicated `coach` per-feature route in Settings → AI Providers,
active BYOK provider, fallback BYOK providers, legacy key, and ordered platform fallback (OpenAI,
Anthropic, Gemini).

## Prompt library

Saved guidance searches answer text, mode names and source titles. Change the order or copy an
answer locally. These controls use the list already loaded for the current item.

**Prompts** in the drawer opens ready prompts in seven groups (`prompts/coachPrompts.ts`), including
Bar-Raiser edge-case/complexity grilling, Staff system-design failure-mode probing, and behavioral
STAR follow-up drills, with fields for the topic, language, difficulty and goal. The chosen text goes in the message box, below anything
already typed, and the learner sends it. **Save as prompt** keeps a typed message for next time; own
prompts sit beside the built-in ones. The dialog and its data load on first use.

The prompts the server lists are buttons in an empty conversation and send at once. Two show for each
area (Learn, Jobs, Business, connected servers), the area the learner is in comes first, and **More
prompts** shows the rest. The server sends no area, so `prompts/connectorPrompts.ts` maps names to
one: add a new server prompt there, or it shows under "More from LinearBits".
