import * as THREE from 'three'
import { WORLD_HALF_SIZE, type ProjectileTarget, type ShipState } from '../simulation.ts'
import { createChestVisuals, type ChestVisual } from './chest-visuals.ts'

interface Chest extends ProjectileTarget, ChestVisual {
  hits: number
}

export function createChests(
  scene: THREE.Scene,
  player: ShipState,
  bots: readonly ProjectileTarget[],
  dropGold: (x: number, z: number, time: number) => void,
) {
  const chests: Chest[] = []
  const visuals = createChestVisuals(scene)
  const respawns = new Set<ReturnType<typeof setTimeout>>()

  function spawn(): void {
    let x = 0
    let z = 0
    let found = false
    for (let attempt = 0; attempt < 1000; attempt++) {
      x = (Math.random() * 2 - 1) * (WORLD_HALF_SIZE - 3)
      z = (Math.random() * 2 - 1) * (WORLD_HALF_SIZE - 3)
      if (Math.hypot(x - player.x, z - player.z) < 10) continue
      if (chests.some((chest) => Math.hypot(x - chest.x, z - chest.z) < 4)) continue
      if (bots.some((bot) => Math.hypot(x - bot.x, z - bot.z) < 4)) continue
      found = true
      break
    }
    if (!found) throw new Error('Unable to find space for a chest')

    chests.push({ x, z, halfWidth: 0.9, halfLength: 0.7, hits: 0, ...visuals.create(x, z) })
  }

  const count = 10 + Math.floor(Math.random() * 11)
  for (let i = 0; i < count; i++) spawn()

  function hit(index: number, time: number): void {
    const chest = chests[index]
    chest.hits++
    visuals.setHits(chest, chest.hits)
    if (chest.hits === 5) {
      chests.splice(index, 1)
      visuals.remove(chest, time)
      dropGold(chest.x, chest.z, time)
      const timer = globalThis.setTimeout(() => {
        respawns.delete(timer)
        spawn()
      }, 10_000)
      respawns.add(timer)
    }
  }

  function update(camera: THREE.Camera, delta: number, time: number): void {
    for (const chest of chests) {
      visuals.update(chest, camera, time)
    }
    visuals.updateExplosions(delta)
  }

  function dispose(): void {
    for (const timer of respawns) clearTimeout(timer)
    respawns.clear()
    visuals.dispose()
  }

  return { targets: chests, hit, update, dispose }
}
