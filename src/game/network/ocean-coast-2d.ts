import type { OceanIsland } from './ocean.ts'

const shallowDistance = 20

interface CoastSegment {
  x: number
  z: number
  dx: number
  dz: number
  lengthSquared: number
}

interface CoastIsland {
  minX: number
  maxX: number
  minZ: number
  maxZ: number
  segments: CoastSegment[]
}

export function createCoastalSampler() {
  let signature = ''
  let coasts: CoastIsland[] = []

  function update(islands: Iterable<OceanIsland>): void {
    const snapshot = Array.from(islands, (island) => ({
      x: island.x,
      z: island.z,
      points: Array.from(island.points ?? [], ({ x, z }) => ({ x, z })),
    }))
    const nextSignature = JSON.stringify(snapshot)
    if (signature === nextSignature) return
    signature = nextSignature
    coasts = []
    for (const island of snapshot) {
      if (!Number.isFinite(island.x) || !Number.isFinite(island.z) || island.points.length < 3 ||
          island.points.some((point) => !Number.isFinite(point.x) || !Number.isFinite(point.z))) continue
      const xs = island.points.map((point) => island.x + point.x)
      const zs = island.points.map((point) => island.z + point.z)
      const segments = island.points.map((point, index) => {
        const next = island.points[(index + 1) % island.points.length]!
        const dx = next.x - point.x
        const dz = next.z - point.z
        return { x: island.x + point.x, z: island.z + point.z, dx, dz, lengthSquared: dx * dx + dz * dz }
      })
      coasts.push({
        minX: Math.min(...xs) - shallowDistance, maxX: Math.max(...xs) + shallowDistance,
        minZ: Math.min(...zs) - shallowDistance, maxZ: Math.max(...zs) + shallowDistance,
        segments,
      })
    }
  }

  function sample(x: number, z: number): number {
    let nearestSquared = shallowDistance * shallowDistance
    for (const island of coasts) {
      if (x < island.minX || x > island.maxX || z < island.minZ || z > island.maxZ) continue
      for (const segment of island.segments) {
        const offsetX = x - segment.x
        const offsetZ = z - segment.z
        const fraction = segment.lengthSquared === 0 ? 0 : Math.max(0, Math.min(1,
          (offsetX * segment.dx + offsetZ * segment.dz) / segment.lengthSquared,
        ))
        const dx = offsetX - fraction * segment.dx
        const dz = offsetZ - fraction * segment.dz
        nearestSquared = Math.min(nearestSquared, dx * dx + dz * dz)
      }
    }
    const distance = Math.sqrt(nearestSquared) / shallowDistance
    return 1 - distance * distance * (3 - 2 * distance)
  }

  return { update, sample }
}