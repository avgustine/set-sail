import * as THREE from 'three'
import { sampleWeatherAt, type WeatherSampler } from './conditions.ts'
import type { WeatherEffect, WeatherFrame } from './types.ts'

const cellSize = 10
const cellRadius = 5
const dropsPerCell = 16
const cellCount = (cellRadius * 2 + 1) ** 2
const dropCount = cellCount * dropsPerCell

function random(x: number, z: number, seed: number): number {
  const value = Math.sin(x * 127.1 + z * 311.7 + seed * 74.7) * 43758.5453
  return value - Math.floor(value)
}

export function createRain(scene: THREE.Scene, sampleWeather: WeatherSampler = sampleWeatherAt): WeatherEffect {
  const geometry = new THREE.BufferGeometry()
  const positions = new Float32Array(dropCount * 6)
  const opacity = new Float32Array(dropCount * 2)
  const positionAttribute = new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage)
  const opacityAttribute = new THREE.BufferAttribute(opacity, 1).setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute('position', positionAttribute)
  geometry.setAttribute('rainOpacity', opacityAttribute)
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `
      attribute float rainOpacity;
      varying float opacity;
      void main() {
        opacity = rainOpacity;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying float opacity;
      void main() {
        gl_FragColor = vec4(0.75, 0.85, 0.95, opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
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
        const intensity = sampleWeather((cellX + 0.5) * cellSize, (cellZ + 0.5) * cellSize, weatherTime).raininess * 0.55
        for (let drop = 0; drop < dropsPerCell; drop++) {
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
          opacity[index * 2] = intensity
          opacity[index * 2 + 1] = intensity
          index++
        }
      }
    }
    positionAttribute.needsUpdate = true
    opacityAttribute.needsUpdate = true
  }

  return { update }
}
