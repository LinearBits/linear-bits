type ModuleActiveCheck = (id: string, isFlagEnabled: (key: string) => boolean) => boolean;

/**
 * The feature flags that must all be on for module `id` to be active, or null
 * when it never is (it is unknown or its `requires` form a cycle). Activation
 * is a conjunction of module flags along the `requires` graph, so asking with
 * every flag on visits each of them once.
 */
export function moduleActivationFlags(
  id: string,
  isActive: ModuleActiveCheck,
): readonly string[] | null {
  const flags = new Set<string>();
  const active = isActive(id, (key) => {
    flags.add(key);
    return true;
  });
  return active ? [...flags] : null;
}
