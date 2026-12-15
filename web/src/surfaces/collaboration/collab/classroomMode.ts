/**
 * Classroom mode (preview) — instructor drives, students follow.
 * Thin v1 maps onto existing hostFollow / hostFrameFollow collab runtime flags.
 * Surfaces that call isClassroomModeEnabled should label the chrome as Preview;
 * roster / breakout / durable prefs are not production-complete.
 */

type ClassroomRole = 'instructor' | 'student';

export interface ClassroomSessionPrefs {
  role: ClassroomRole;
  /** When true, students lock pan/zoom to the instructor viewport. */
  followInstructor: boolean;
  /** When true, only the instructor can advance the frame player. */
  instructorDrivesPlayback: boolean;
}

export interface ClassroomModeContext {
  /** True once a collab/interview room has a host peer (or this client is host). */
  hasHost: boolean;
  isCollaborating?: boolean;
}

/** Classroom chrome is available whenever an interview/collab session has a host. */
export function isClassroomModeEnabled(ctx?: ClassroomModeContext): boolean {
  if (!ctx) return false;
  return !!ctx.hasHost && (ctx.isCollaborating ?? true);
}

/** Students with instructor-driven playback cannot scrub/play locally. */
export function isPlaybackReadOnly(prefs: ClassroomSessionPrefs): boolean {
  return prefs.role === 'student' && prefs.instructorDrivesPlayback;
}

export function prefsFromCollabRuntime(opts: {
  isHost: boolean;
  hostFollow: boolean;
  hostFrameFollow: boolean;
}): ClassroomSessionPrefs {
  return {
    role: opts.isHost ? 'instructor' : 'student',
    followInstructor: opts.hostFollow,
    instructorDrivesPlayback: opts.hostFrameFollow,
  };
}
