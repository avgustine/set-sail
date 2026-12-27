import * as THREE from 'three'
import { floatShip } from './water.ts'
import type { WaveStrength } from './waves.ts'

const spacing = 12
const visibleRadius = 85

export function createBoundaryBuoys(scene: THREE.Scene, waveStrength: WaveStrength) {
  const group = new THREE.Group()
  group.name = 'boundary-buoys'
  scene.add(group)
  const geometries = [
    new THREE.CylinderGeometry(0.65, 0.48, 0.9, 12),
    new THREE.CylinderGeometry(0.67, 0.65, 0.22, 12),
    new THREE.CylinderGeometry(0.26, 0.67, 0.42, 12),
    new THREE.CylinderGeometry(0.07, 0.07, 0.65, 8),
    new THREE.SphereGeometry(0.18, 10, 6),
  ]
  const red = new THREE.MeshStandardMaterial({ color: 0xc5352c, roughness: 0.7 })
  const white = new THREE.MeshStandardMaterial({ color: 0xf3e7d0, roughness: 0.75 })
  const metal = new THREE.MeshStandardMaterial({ color: 0x403b35, metalness: 0.4, roughness: 0.6 })
  const lamp = new THREE.MeshBasicMaterial({ color: 0xffc867 })
  const materials = [red, white, red, metal, lamp]
  const heights = [0.26, 0.82, 1.14, 1.67, 2.08]
  const active = new Map<string, THREE.Group>()
  const pool: THREE.Group[] = []
  let currentSize = 0

  function createBuoy(): THREE.Group {
    const buoy = new THREE.Group()
    buoy.name = 'boundary-buoy'
    geometries.forEach((geometry, index) => {
      const mesh = new THREE.Mesh(geometry, materials[index])
      mesh.position.y = heights[index]
      buoy.add(mesh)
    })
    return buoy
  }

  function update(worldSize: number, x: number, z: number, time: number): void {
    if (!Number.isFinite(worldSize) || worldSize <= 0) throw new RangeError('Invalid server world size')
    if (worldSize !== currentSize) {
      for (const buoy of active.values()) {
        group.remove(buoy)
        pool.push(buoy)
      }
      active.clear()
      currentSize = worldSize
    }

    const half = worldSize / 2
    const count = Math.ceil(worldSize / spacing)
    const step = worldSize / count
    const desired = new Map<string, { x: number, z: number }>()
    const edges = [
      { fixed: -half, along: x, across: z, start: -half, direction: 1, horizontal: true },
      { fixed: half, along: z, across: x, start: -half, direction: 1, horizontal: false },
      { fixed: half, along: x, across: z, start: half, direction: -1, horizontal: true },
      { fixed: -half, along: z, across: x, start: half, direction: -1, horizontal: false },
    ] as const
    edges.forEach((edge, side) => {
      if (Math.abs(edge.across - edge.fixed) > visibleRadius) return
      const center = (edge.along - edge.start) * edge.direction / step
      const first = Math.max(0, Math.ceil(center - visibleRadius / step))
      const last = Math.min(count - 1, Math.floor(center + visibleRadius / step))
      for (let index = first; index <= last; index++) {
        const along = edge.start + edge.direction * index * step
        desired.set(`${side}:${index}`, edge.horizontal ? { x: along, z: edge.fixed } : { x: edge.fixed, z: along })
      }
    })
    for (const [id, buoy] of active) {
      if (desired.has(id)) continue
      active.delete(id)
      group.remove(buoy)
      pool.push(buoy)
    }
    for (const [id, position] of desired) {
      let buoy = active.get(id)
      if (!buoy) {
        buoy = pool.pop() ?? createBuoy()
        buoy.position.set(position.x, 0, position.z)
        group.add(buoy)
        active.set(id, buoy)
      }
      floatShip(buoy, 0, time, waveStrength.value)
    }
  }

  function dispose(): void {
    scene.remove(group)
    group.clear()
    active.clear()
    pool.length = 0
    for (const geometry of geometries) geometry.dispose()
    red.dispose()
    white.dispose()
    metal.dispose()
    lamp.dispose()
  }

  return { update, dispose }
}
