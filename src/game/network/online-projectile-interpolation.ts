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
      const blend = 1 - Math.exp(-22 * delta)
      existing.x += (projectile.x - existing.x) * blend
      existing.z += (projectile.z - existing.z) * blend
      existing.angle = projectile.angle
    }
    for (const id of rendered.keys()) {
      if (!projectiles.has(id)) rendered.delete(id)
    }
    return rendered
  }

  return { update }
}
