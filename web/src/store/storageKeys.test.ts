import { describe, expect, it } from 'vitest';
import { STORAGE_KEYS } from './storageKeys';

/**
 * These values are an on-disk contract: every string must stay byte-identical to
 * what shipped before the keys were centralized, or existing users lose saved
 * progress/projects/drafts. Pin them so no refactor can silently change a value.
 */
describe('STORAGE_KEYS', () => {
  it('static keys are byte-identical to their pre-registry values', () => {
    expect(STORAGE_KEYS.PROJECTS).toBe('linear-pad:projects');
    expect(STORAGE_KEYS.PROGRESS).toBe('linear-pad:progress');
    expect(STORAGE_KEYS.PREP_PLAN_ACTIVE).toBe('linear-pad:prep-plan-active');
    expect(STORAGE_KEYS.LAYOUTS).toBe('linear-pad:layouts');
    expect(STORAGE_KEYS.CANVAS_PREFS).toBe('linear-pad:canvas-prefs');
    expect(STORAGE_KEYS.DEFAULTS).toBe('linear-pad:defaults');
    expect(STORAGE_KEYS.LAST_ITEM).toBe('linear-pad:last-item');
    expect(STORAGE_KEYS.FOCUS_TIMER).toBe('linear-pad:focus-timer');
    expect(STORAGE_KEYS.STUDIO_GALLERY_DENSITY).toBe('linear-pad:studio-gallery-density');
    expect(STORAGE_KEYS.STUDIO_GALLERY_RECENT_QUERIES).toBe(
      'linear-pad:studio-gallery-recent-queries',
    );
    expect(STORAGE_KEYS.EDITOR_PREFS).toBe('linear-pad:editor-prefs');
    expect(STORAGE_KEYS.PROGRAMMING_LANGUAGE).toBe('linear-pad:programming-language');
    expect(STORAGE_KEYS.OVERVIEW_LAYOUT).toBe('linear-pad:overview-layout');
    expect(STORAGE_KEYS.ASIDE_WIDGETS).toBe('linear-pad:aside-widgets');
    expect(STORAGE_KEYS.ASSEMBLE_LAYOUT).toBe('linear-pad:assemble-layout');
    expect(STORAGE_KEYS.STUDIO_TAB).toBe('linear-pad:studio-tab');
    expect(STORAGE_KEYS.APP_TABS).toBe('linear-pad:app-tabs');
    expect(STORAGE_KEYS.APP_TABS_CLEAR_ON_QUIT).toBe('linear-pad:app-tabs-clear-on-quit');
    expect(STORAGE_KEYS.MOBILE_SESSION).toBe('linear-pad:mobile-session');
    expect(STORAGE_KEYS.SRS_DECK).toBe('linear-pad:srs-deck');
    expect(STORAGE_KEYS.INSTALL_PROMPT_DISMISSED).toBe('linear-pad:install-prompt-dismissed');
    expect(STORAGE_KEYS.SWIPE_QR_DISMISSED).toBe('linear-pad:swipe-qr-dismissed');
    expect(STORAGE_KEYS.COMMAND_PALETTE_RECENTS).toBe('linear-pad:command-palette-recents');
    expect(STORAGE_KEYS.MEMORIZE_ARRAY_STATE).toBe('linear-pad:memorize-array-state');
    expect(STORAGE_KEYS.MEMORIZE_DP_STATE).toBe('linear-pad:memorize-dp-state');
    expect(STORAGE_KEYS.INTERVIEW_HOST_ROOM).toBe('linear-pad:interview-host-room');
    expect(STORAGE_KEYS.MOCK_ASSESSMENT).toBe('linear-pad:mock-assessment');
    expect(STORAGE_KEYS.INTERVIEW_STUDIO_LAYOUT).toBe('interview-studio-layout');
    expect(STORAGE_KEYS.INTERVIEW_STUDIO_PREP_FOCUS).toBe('interview-studio-prep-focus');
    expect(STORAGE_KEYS.INTERVIEW_SIDEBAR_PINS).toBe('linear-pad:interview-sidebar-pins');
    expect(STORAGE_KEYS.RUN_PROBLEM_COLUMN).toBe('linear-pad:run-problem-column');
    expect(STORAGE_KEYS.LEARNER_BOOKMARKS).toBe('linear-pad:learner-bookmarks');
    expect(STORAGE_KEYS.LEARNER_PROBLEM_TAGS).toBe('linear-pad:learner-problem-tags');
    expect(STORAGE_KEYS.BRIEF_GUIDED_MODE).toBe('linear-pad:brief-guided-mode');
    expect(STORAGE_KEYS.ROOMS_STUDIO_VIEW).toBe('linear-pad:rooms-studio-view');
    expect(STORAGE_KEYS.BRIEF_GUIDED_HINT_SEEN).toBe('linear-pad:brief-guided-hint-seen');
    expect(STORAGE_KEYS.PENDING_PLAN_CHECKOUT).toBe('linear-pad:pending-plan-checkout');
    expect(STORAGE_KEYS.PENDING_PLAN_PURCHASE).toBe('linear-pad:pending-plan-purchase');
    expect(STORAGE_KEYS.ACQUISITION).toBe('linear-pad:acquisition');
    expect(STORAGE_KEYS.MULTI_SCRATCH_SPLIT).toBe('linear-pad:multi-scratch-split');
    expect(STORAGE_KEYS.MULTI_SCRATCH_COLUMNS).toBe('linear-pad:multi-scratch-columns');
    expect(STORAGE_KEYS.MULTI_SCRATCH_COLUMN_WIDTHS).toBe('linear-pad:multi-scratch-column-widths');
    expect(STORAGE_KEYS.MULTI_SCRATCH_STUDIO_FOCUS).toBe('linear-pad:multi-scratch-studio-focus');
    // Legacy non-namespaced values — keep byte-identical for existing prefs.
    expect(STORAGE_KEYS.STUDIO_DOCK).toBe('learning-studio-dock-v2');
    expect(STORAGE_KEYS.LEARNING_SESSION).toBe('linear-learn:learning-session:v1');
  });

  it('templated keys produce byte-identical strings', () => {
    expect(STORAGE_KEYS.OVERVIEW_VIEW('two-sum')).toBe('linear-pad:overview-view:two-sum');
    expect(STORAGE_KEYS.CODE_PHASE('two-sum', 0)).toBe('linear-pad:code-phase:two-sum:0');
    expect(STORAGE_KEYS.REASSEMBLE_PROGRESS('two-sum', 1)).toBe(
      'linear-pad:reassemble-progress:two-sum:1',
    );
    expect(STORAGE_KEYS.DRAFT('two-sum', 'recall')).toBe('linear-pad:draft:two-sum:recall');
    expect(STORAGE_KEYS.NOTES('two-sum')).toBe('linear-pad:notes:two-sum');
    expect(STORAGE_KEYS.SCRATCH_NAVIGATOR('page')).toBe('linear-pad:scratch-navigator:page');
    expect(STORAGE_KEYS.BRIEF_GUIDED_MARKS('two-sum')).toBe(
      'linear-pad:brief-guided-marks:two-sum',
    );
    expect(STORAGE_KEYS.EDGE_CASES('two-sum')).toBe('linear-pad:edgecases:two-sum');
    expect(STORAGE_KEYS.RUSH_BEST('two-sum', 'recall')).toBe('linear-pad:rush-best:two-sum:recall');
    expect(STORAGE_KEYS.ASSEMBLE_GAME_BEST('rush', 'two-sum:0')).toBe(
      'linear-pad:assemble-best:rush:two-sum:0',
    );
    expect(STORAGE_KEYS.DATA_STRUCTURE_TOPIC_INTRO_HIDDEN_UNTIL('strings')).toBe(
      'linear-pad:data-structure-topic-intro-hidden-until:strings',
    );
    expect(STORAGE_KEYS.MEMORY_ROOM_HIDDEN_UNTIL('two-sum-sorted')).toBe(
      'linear-pad:memory-room-hidden-until:two-sum-sorted',
    );
    expect(STORAGE_KEYS.MEMORY_LANGUAGE_QUIZ_HIDDEN_ON).toBe(
      'linear-pad:memory-language-quiz-hidden-on',
    );
    expect(STORAGE_KEYS.MEMORY_ROOM_CHOICES).toBe('linear-pad:memory-room-choices');
    expect(STORAGE_KEYS.MEMORY_ROOM_RECALL_LOG).toBe('linear-pad:memory-room:recall-log:v1');
    expect(STORAGE_KEYS.MEMORY_ROOM_DRILL_SCORES).toBe('linear-pad:memory-room:drills:v1');
    expect(STORAGE_KEYS.MEMORY_ROOM_NOTES).toBe('linear-pad:memory-room:notes:v1');
    expect(STORAGE_KEYS.MEMORY_ROOM_NARRATE).toBe('linear-pad:memory-room:narrate');
    expect(STORAGE_KEYS.MEMORY_ROOM_WALK_SCOPE).toBe('linear-pad:memory-room:walk-scope:v1');
    expect(STORAGE_KEYS.MEMORY_ROOM_SESSION_PLAN).toBe('linear-pad:memory-room:session-plan:v1');
    expect(STORAGE_KEYS.MEMORY_ROOMS_JUMP_RECENTS).toBe('linear-pad:memory-rooms:jump-recents:v1');
    expect(STORAGE_KEYS.MEMORY_ROOMS_LAST_DOOR).toBe('linear-pad:memory-rooms:last-door');
    expect(STORAGE_KEYS.INTERVIEW_CANDIDATE_JOINED('ABCD')).toBe('interview:candidate-joined:ABCD');
  });
});
