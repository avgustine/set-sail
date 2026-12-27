import * as THREE from 'three'
import { createCoinAppearance, floatCoin } from '../world-rewards/coin-visuals.ts'
import type { WaveStrength } from '../world/waves.ts'
import type { OceanCoin } from './ocean'

export function createOnlineGold(scene: THREE.Scene, waveStrength: WaveStrength = { value: 1 }) {
  const { geometry, material } = createCoinAppearance()
  const meshes = new Map<string, THREE.Mesh>()

  function update(coins: ReadonlyMap<string, OceanCoin>, time: number): void {
    for (const [id, coin] of coins) {
      let mesh = meshes.get(id)
      if (!mesh) {
        mesh = new THREE.Mesh(geometry, material)
        meshes.set(id, mesh)
        scene.add(mesh)
      }
      mesh.position.x = coin.x
      mesh.position.z = coin.z
      floatCoin(mesh, time, 0, waveStrength.value)
    }
    for (const [id, mesh] of meshes) {
      if (!coins.has(id)) {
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
