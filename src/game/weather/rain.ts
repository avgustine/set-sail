import * as THREE from 'three'
import { createRainNodeMaterial } from './rain-node-material.ts'
import type { WeatherSampler } from './conditions.ts'
import type { WeatherEffect, WeatherFrame } from './types.ts'

const cellSize = 10
const cellRadius = 5
const baseDropsPerCell = 16
const dropsPerCell = 64
const cellCount = (cellRadius * 2 + 1) ** 2
const dropCount = cellCount * dropsPerCell

function random(x: number, z: number, seed: number): number {
  const value = Math.sin(x * 127.1 + z * 311.7 + seed * 74.7) * 43758.5453
  return value - Math.floor(value)
}

export function createRain(
  scene: THREE.Scene, sampleWeather: WeatherSampler, rainMaterial?: THREE.Material,
): WeatherEffect {
  const geometry = new THREE.BufferGeometry()
  const positions = new Float32Array(dropCount * 6)
  const opacity = new Float32Array(dropCount * 2)
  const positionAttribute = new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage)
  const opacityAttribute = new THREE.BufferAttribute(opacity, 1).setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute('position', positionAttribute)
  geometry.setAttribute('rainOpacity', opacityAttribute)
  const material = rainMaterial ?? createRainNodeMaterial()
  const mesh = new THREE.LineSegments(geometry, material)
  mesh.frustumCulled = false
  scene.add(mesh)

  function update({ x, z, time, weatherTime }: WeatherFrame): void {
    const centerX = Math.floor(x / cellSize)
    const centerZ = Math.floor(z / cellSize)
    let index = 0
    for (let row = -cellRadius; row <= cellRadius; row++) {
      for (let column = -cellRadius; column <= cellRadius; column++) {
        const cellX = centerX + column
        const cellZ = centerZ + row
        const conditions = sampleWeather((cellX + 0.5) * cellSize, (cellZ + 0.5) * cellSize, weatherTime)
        for (let drop = 0; drop < dropsPerCell; drop++) {
          const density = drop < baseDropsPerCell
            ? conditions.raininess
            : THREE.MathUtils.clamp(conditions.rainDensity - conditions.raininess -
              (drop - baseDropsPerCell) / baseDropsPerCell, 0, 1)
          if (density <= 0) {
            opacity[index * 2] = 0
            opacity[index * 2 + 1] = 0
            index++
            continue
          }
          const progress = (time * 0.6 + random(cellX, cellZ, drop * 3 + 2)) % 1
          const dropX = (cellX + random(cellX, cellZ, drop * 3)) * cellSize
          const dropZ = (cellZ + random(cellX, cellZ, drop * 3 + 1)) * cellSize
          const dropY = 0.5 + (1 - progress) * 14
          const offset = index * 6
          positions[offset] = dropX
          positions[offset + 1] = dropY
          positions[offset + 2] = dropZ
          positions[offset + 3] = dropX + 0.18
          positions[offset + 4] = Math.min(dropY + 1, 14.5)
          positions[offset + 5] = dropZ
          opacity[index * 2] = density * 0.55
          opacity[index * 2 + 1] = density * 0.55
          index++
        }
      }
    }
    positionAttribute.needsUpdate = true
    opacityAttribute.needsUpdate = true
  }

  function dispose(): void {
    scene.remove(mesh)
    geometry.dispose()
    material.dispose()
  }

  return { update, dispose }
}
