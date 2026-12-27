import * as THREE from 'three'
import { createChestVisuals, type ChestVisual } from '../world-rewards/chest-visuals.ts'
import type { WaveStrength } from '../world/waves.ts'
import type { OceanChest } from './ocean'

export function createOnlineChests(scene: THREE.Scene, waveStrength: WaveStrength = { value: 1 }) {
  const visuals = createChestVisuals(scene, waveStrength)
  const chests = new Map<string, ChestVisual>()

  function update(serverChests: ReadonlyMap<string, OceanChest>, camera: THREE.Camera, delta: number, time: number): void {
    for (const [id, chest] of serverChests) {
      let visual = chests.get(id)
      if (!visual) {
        visual = visuals.create(chest.x, chest.z)
        chests.set(id, visual)
      }
      visual.mesh.position.x = chest.x
      visual.mesh.position.z = chest.z
      visuals.setHits(visual, chest.hits)
      visuals.update(visual, camera, time)
    }
    for (const [id, visual] of chests) {
      if (!serverChests.has(id)) {
        visuals.remove(visual, time)
        chests.delete(id)
      }
    }
    visuals.updateExplosions(delta)
  }

  function dispose(): void {
    visuals.dispose()
    chests.clear()
  }

  return { update, dispose }
}
