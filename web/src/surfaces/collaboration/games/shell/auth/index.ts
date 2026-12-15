import { useMemo } from 'react';
import { useAuthOptional } from '@/platform/session/authContext';

/** The profile fields the arcade shows (a subset of the LinearBits profile). */
interface GamesProfile {
  id: string;
  display_name: string;
  avatar_seed: string;
  email?: string | undefined;
  is_admin?: boolean | undefined;
  is_anonymous: boolean;
  xp: number;
  level: number;
}

type ProfilePatch = Partial<Pick<GamesProfile, 'display_name' | 'avatar_seed'>>;

/**
 * The arcade's view of the LinearBits session. The arcade runs inside Learn's
 * AuthProvider, so the player is the signed-in account; there is no separate
 * games sign-in.
 */
export interface AuthApi {
  configured: boolean;
  loading: boolean;
  userId: string | null;
  profile: GamesProfile | null;
  isAnonymous: boolean;
  ensureSignedIn: () => Promise<string | null>;
  /** Rejects with the server's message when the profile could not be saved. */
  updateMyProfile: (patch: ProfilePatch) => Promise<void>;
}

const SIGNED_OUT: AuthApi = {
  configured: false,
  loading: false,
  userId: null,
  profile: null,
  isAnonymous: true,
  ensureSignedIn: async () => null,
  updateMyProfile: async () => {},
};

export function useAuth(): AuthApi {
  const auth = useAuthOptional();
  return useMemo<AuthApi>(() => {
    if (!auth) return SIGNED_OUT;
    const { configured, loading, userId, profile, isAnonymous, ensureSignedIn } = auth;
    return {
      configured,
      loading,
      userId,
      profile,
      isAnonymous,
      ensureSignedIn,
      updateMyProfile: async (patch) => {
        const result = await auth.updateMyProfile(patch);
        if (result.error) throw new Error(result.error);
      },
    };
  }, [auth]);
}

/**
 * Before a room opens: remember the lobby name, make sure a session exists,
 * and name a guest profile after it. A real account keeps its own name.
 */
export async function preparePlayer(auth: AuthApi, name: string): Promise<void> {
  if (!auth.configured) return;
  await auth.ensureSignedIn();
  if (auth.isAnonymous) await auth.updateMyProfile({ display_name: name });
}
