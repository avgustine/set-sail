import * as THREE from 'three'
import { createProjectileAppearance } from '../entities/projectile-visuals.ts'
import { sampleWaves } from '../world/waves.ts'
import type { OceanProjectile } from './ocean'

export function createOnlineProjectiles(scene: THREE.Scene) {
  const { geometry, material } = createProjectileAppearance()
  const meshes = new Map<string, THREE.Mesh>()

  function update(projectiles: ReadonlyMap<string, OceanProjectile>, delta: number, time: number): void {
    const amount = 1 - Math.exp(-20 * delta)
    for (const [id, projectile] of projectiles) {
      let mesh = meshes.get(id)
      if (!mesh) {
        mesh = new THREE.Mesh(geometry, material)
        mesh.position.set(projectile.x, 0, projectile.z)
        meshes.set(id, mesh)
        scene.add(mesh)
      } else {
        mesh.position.x = THREE.MathUtils.lerp(mesh.position.x, projectile.x, amount)
        mesh.position.z = THREE.MathUtils.lerp(mesh.position.z, projectile.z, amount)
      }
      mesh.position.y = sampleWaves(mesh.position.x, mesh.position.z, time).height + 0.6
    }
    for (const [id, mesh] of meshes) {
      if (!projectiles.has(id)) {
        scene.remove(mesh)
        meshes.delete(id)
      }
    }
  }

  function dispose(): void {
    for (const mesh of meshes.values()) scene.remove(mesh)
    meshes.clear()
    geometry.dispose()
    material.dispose()
  }

  return { update, dispose }
}
