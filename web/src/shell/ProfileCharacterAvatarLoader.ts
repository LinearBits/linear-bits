import type { ComponentType } from 'react';
import type { ProfileCharacterAvatar } from './ProfileCharacterAvatar';

type AvatarComponent = typeof ProfileCharacterAvatar;
type AvatarProps = Parameters<AvatarComponent>[0];

/** What a dynamic import of the avatar module can actually hand back. */
type AvatarModule = Readonly<{ ProfileCharacterAvatar?: AvatarComponent }> | undefined;

/**
 * `React.lazy` payload for a module namespace. A tab still running a retired
 * deploy asks for a chunk the server no longer has, and the server answers
 * with its missing-module stub (it schedules the reload, exports no names).
 * The bundler reads the avatar's namespace off that stub as `undefined`, so a
 * bare `module.ProfileCharacterAvatar` threw inside the header error boundary
 * on every signed-in page. The fallback keeps the header standing until the
 * stub's reload lands.
 */
export function resolveProfileCharacterAvatar(
  module: AvatarModule,
  fallback: ComponentType<AvatarProps>,
): { default: ComponentType<AvatarProps> } {
  return { default: module?.ProfileCharacterAvatar ?? fallback };
}

/**
 * Loader for `lazy()`: the avatar stays off the boot graph (it drags the cast
 * art and the picker), and a missing chunk degrades to `fallback`.
 */
export function loadProfileCharacterAvatar(
  fallback: ComponentType<AvatarProps>,
): Promise<{ default: ComponentType<AvatarProps> }> {
  return import('./ProfileCharacterAvatar').then((module: AvatarModule) =>
    resolveProfileCharacterAvatar(module, fallback),
  );
}
