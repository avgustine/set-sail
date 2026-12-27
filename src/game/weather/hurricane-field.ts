import type { HurricaneState } from './conditions.ts'

export function smoothstep(value: number): number {
  const clamped = Math.max(0, Math.min(1, value))
  return clamped * clamped * (3 - 2 * clamped)
}

export function hurricaneFieldAt(hurricanes: Iterable<Readonly<HurricaneState>>, x: number, z: number) {
  let noEyes = 1
  let noWalls = 1
  let strongest = 0
  for (const hurricane of hurricanes) {
    const radius = Math.hypot(x - hurricane.x, z - hurricane.z)
    noEyes *= smoothstep((radius - hurricane.eyeRadius * 0.7) / (hurricane.eyeRadius * 0.3))
    const outside = smoothstep((radius - hurricane.wallRadius) / (hurricane.outerRadius - hurricane.wallRadius))
    noWalls *= outside
    strongest = Math.max(strongest, (1 - outside) * (hurricane.category - 1) / 4)
  }
  return {
    eye: 1 - noEyes,
    storm: noEyes * (1 - noWalls),
    background: noEyes * noWalls,
    severity: noEyes * strongest,
  }
}
