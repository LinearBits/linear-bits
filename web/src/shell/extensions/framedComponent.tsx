import { lazy, type ComponentType } from 'react';
import { canAccessExtension } from '@/lib/extensions/access';
import {
  getExtensionModuleAccess,
  isExtensionEnabled,
  type ExtensionComponentLoader,
} from '@/lib/extensions/contributions';
import { ExtensionFrame, useExtensionHostServices } from './ExtensionFrame';

/**
 * Lazy extension component wrapped in its own error boundary and host scope,
 * so `usePlatformHost()` works inside it and a crash stays inside its area.
 * It renders nothing while its own `flag` or its module (pack switch and
 * required packs) is off, unless `ignoreModuleSwitch` is set: admin views stay
 * reachable so operators can inspect a module that is switched off.
 */
export function framedExtensionComponent(
  load: ExtensionComponentLoader,
  extensionId: string,
  label: string,
  flag?: string,
  { ignoreModuleSwitch = false }: { ignoreModuleSwitch?: boolean } = {},
): ComponentType {
  const Lazy = lazy(load);
  function FramedExtension(props: Record<string, unknown>) {
    const services = useExtensionHostServices();
    const enabled = ignoreModuleSwitch
      ? !flag || services.isFlagEnabled(flag)
      : isExtensionEnabled(extensionId, flag, services) &&
        canAccessExtension(getExtensionModuleAccess(extensionId), services.viewer);
    if (!enabled) return null;
    return (
      <ExtensionFrame extensionId={extensionId} label={label}>
        <Lazy {...props} />
      </ExtensionFrame>
    );
  }
  FramedExtension.displayName = `Extension(${label})`;
  return FramedExtension as ComponentType;
}
