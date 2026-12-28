import * as THREE from 'three'
import { createCoinAppearance } from '../world-rewards/coin-visuals.ts'
import { sampleWaves, type WaveStrength } from '../world/waves.ts'
import type { OceanCoin } from './ocean'

const INITIAL_CAPACITY = 64

export function createOnlineGold(scene: THREE.Scene, waveStrength: WaveStrength = { value: 1 }) {
  const { geometry, material } = createCoinAppearance()
  const ids: string[] = []
  const indexes = new Map<string, number>()
  const transform = new THREE.Object3D()
  let capacity = INITIAL_CAPACITY

  function createMesh(size: number): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(geometry, material, size)
    mesh.count = ids.length
    mesh.frustumCulled = false
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    return mesh
  }

  let mesh = createMesh(capacity)
  scene.add(mesh)

  function ensureCapacity(required: number): void {
    if (required <= capacity) return
    while (capacity < required) capacity *= 2
    const replacement = createMesh(capacity)
    const matrix = new THREE.Matrix4()
    for (let index = 0; index < ids.length; index++) {
      mesh.getMatrixAt(index, matrix)
      replacement.setMatrixAt(index, matrix)
    }
    replacement.instanceMatrix.needsUpdate = true
    scene.remove(mesh)
    mesh.dispose()
    mesh = replacement
    scene.add(mesh)
  }

  function removeAt(index: number): void {
    const lastIndex = ids.length - 1
    const removedId = ids[index]
    if (removedId === undefined) throw new RangeError(`Missing coin instance at index: ${index}`)
    if (index !== lastIndex) {
      const movedId = ids[lastIndex]
      if (movedId === undefined) throw new Error('Missing last coin instance')
      mesh.getMatrixAt(lastIndex, transform.matrix)
      mesh.setMatrixAt(index, transform.matrix)
      ids[index] = movedId
      indexes.set(movedId, index)
    }
    ids.pop()
    indexes.delete(removedId)
  }

  function update(coins: ReadonlyMap<string, OceanCoin>, time: number): void {
    for (let index = ids.length - 1; index >= 0; index--) {
      const id = ids[index]
      if (id !== undefined && !coins.has(id)) removeAt(index)
    }
    for (const id of coins.keys()) {
      if (indexes.has(id)) continue
      ensureCapacity(ids.length + 1)
      indexes.set(id, ids.length)
      ids.push(id)
    }
    for (let index = 0; index < ids.length; index++) {
      const id = ids[index]
      const coin = id === undefined ? undefined : coins.get(id)
      if (!coin) throw new Error(`Missing server coin for instance: ${id}`)
      const height = sampleWaves(coin.x, coin.z, time, waveStrength.value).height
      transform.position.set(coin.x, height + 0.12, coin.z)
      transform.rotation.set(0, 0, 0)
      transform.scale.setScalar(1)
      transform.updateMatrix()
      mesh.setMatrixAt(index, transform.matrix)
    }
    mesh.count = ids.length
    mesh.instanceMatrix.needsUpdate = true
  }

  function dispose(): void {
    scene.remove(mesh)
    mesh.dispose()
    geometry.dispose()
    material.dispose()
    ids.length = 0
    indexes.clear()
  }

  return { update, dispose }
}
