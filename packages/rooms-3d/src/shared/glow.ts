export function glow(color: string, active: boolean, strength = 1) {
  return { emissive: color, emissiveIntensity: (active ? 1.05 : 0.18) * strength };
}
