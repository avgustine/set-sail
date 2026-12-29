import type { OceanProjectile } from './ocean'

export interface RenderProjectile {
  x: number
  z: number
  angle: number
}

export function createProjectileInterpolator(): {
  update(projectiles: ReadonlyMap<string, OceanProjectile>, delta: number): Map<string, RenderProjectile>
} {
  const rendered = new Map<string, RenderProjectile>()

  function update(projectiles: ReadonlyMap<string, OceanProjectile>, delta: number): Map<string, RenderProjectile> {
    for (const [id, projectile] of projectiles) {
      const existing = rendered.get(id)
      if (!existing) {
        rendered.set(id, { x: projectile.x, z: projectile.z, angle: projectile.angle })
        continue
      }
        const distance = Math.hypot(projectile.x - existing.x, projectile.z - existing.z)
        if (distance > 12) {
            existing.x = projectile.x
            existing.z = projectile.z
        } else {
            const blend = 1 - Math.exp(-26 * delta)
            existing.x += (projectile.x - existing.x) * blend
            existing.z += (projectile.z - existing.z) * blend
        }
        let angleDelta = projectile.angle - existing.angle
        while (angleDelta > Math.PI) angleDelta -= Math.PI * 2
        while (angleDelta < -Math.PI) angleDelta += Math.PI * 2
        existing.angle += angleDelta * (1 - Math.exp(-28 * delta))
    }
    for (const id of rendered.keys()) {
      if (!projectiles.has(id)) rendered.delete(id)
    }
    return rendered
  }

  return { update }
}
