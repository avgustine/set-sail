import * as THREE from 'three'
import { createCloudPuffs } from './cloud-puffs.ts'
import type { HurricaneSampler, WeatherSampler } from './conditions.ts'
import { createHurricaneClouds } from './hurricane-clouds.ts'
import { hurricaneFieldAt } from './hurricane-field.ts'
import type { WeatherEffect, WeatherFrame } from './types.ts'

export function createClouds(scene: THREE.Scene, sampleWeather: WeatherSampler, sampleHurricane?: HurricaneSampler): WeatherEffect {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 128
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Failed to initialize cloud canvas')

  for (const [x, y, radius] of [
    [58, 76, 43], [99, 60, 53], [145, 52, 48], [184, 67, 45], [214, 78, 35],
  ]) {
    const gradient = context.createRadialGradient(x, y, 0, x, y, radius)
    gradient.addColorStop(0, 'rgba(248, 251, 255, 0.95)')
    gradient.addColorStop(0.45, 'rgba(231, 238, 245, 0.8)')
    gradient.addColorStop(0.75, 'rgba(216, 226, 236, 0.35)')
    gradient.addColorStop(1, 'rgba(208, 221, 231, 0)')
    context.fillStyle = gradient
    context.fillRect(x - radius, y - radius, radius * 2, radius * 2)
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  const clouds: { sprite: THREE.Sprite; x: number; z: number; phase: number; extra: boolean; puffIndex: number }[] = []
  const hurricaneClouds = new Map<string, ReturnType<typeof createHurricaneClouds>>()

  const cloudRadius = 8
  const gridSize = (cloudRadius * 2 + 1) * 18
  const { mesh: puffs, material: puffMaterial, opacity: puffOpacity } = createCloudPuffs((cloudRadius * 2 + 1) ** 2)
  const dummy = new THREE.Object3D()
  puffs.name = 'weather-cloud-puffs'
  puffs.frustumCulled = false
  puffs.visible = false
  puffs.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  puffOpacity.setUsage(THREE.DynamicDrawUsage)
  puffMaterial.uniforms.opacity!.value = 0.65
  scene.add(puffs)
  let puffIndex = 0
  for (let row = -cloudRadius; row <= cloudRadius; row++) {
    for (let column = -cloudRadius; column <= cloudRadius; column++) {
      const phase = (row + 4) * 2.3 + (column + 4) * 1.7
      const x = column * 18 + Math.sin(phase) * 4
      const z = row * 18 + Math.cos(phase * 1.2) * 4
      for (const extra of [false, true]) {
        const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, opacity: 0 })
        const sprite = new THREE.Sprite(material)
        sprite.visible = false
        const width = (extra ? 16 : 7) + (Math.sin(phase * 1.4) + 1) * 2
        sprite.scale.set(width, width / 2, 1)
        const cloudX = x + (extra ? 9 : 0)
        const cloudZ = z + (extra ? 9 : 0)
        sprite.position.set(cloudX, (extra ? 10 : 9) + Math.sin(phase) * 1.5, cloudZ)
        scene.add(sprite)
        clouds.push({ sprite, x: cloudX, z: cloudZ, phase, extra, puffIndex: extra ? -1 : puffIndex++ })
      }
    }
  }

  function update({ x, z, weatherTime: time }: WeatherFrame): void {
    const hurricanes = sampleHurricane?.()
    let visiblePuffs = false
    puffMaterial.uniforms.focus!.value.set(x, z)
    for (const cloud of clouds) {
      const shiftX = Math.round((x - cloud.x) / gridSize) * gridSize
      const shiftZ = Math.round((z - cloud.z) / gridSize) * gridSize
      cloud.sprite.position.x = cloud.x + shiftX + Math.sin(time * 0.04 + cloud.phase) * 3
      cloud.sprite.position.z = cloud.z + shiftZ + Math.cos(time * 0.03 + cloud.phase) * 2
      const conditions = sampleWeather(cloud.sprite.position.x, cloud.sprite.position.z, time)
      cloud.sprite.material.opacity = cloud.extra
        ? conditions.cloudDensity * 0.76
        : conditions.cloudiness * 0.48 + conditions.cloudDensity * 0.2
      if (hurricanes?.size) {
        const { storm } = hurricaneFieldAt(hurricanes.values(), cloud.sprite.position.x, cloud.sprite.position.z)
        cloud.sprite.material.opacity *= 1 - storm * 0.85
      }
      cloud.sprite.visible = cloud.sprite.material.opacity > 0.001
      cloud.sprite.material.color.setRGB(conditions.cloudRed, conditions.cloudGreen, conditions.cloudBlue)
      if (cloud.puffIndex >= 0) {
        puffOpacity.setX(cloud.puffIndex, cloud.sprite.material.opacity)
        if (cloud.sprite.visible) {
          visiblePuffs = true
          const width = cloud.sprite.scale.x
          dummy.position.copy(cloud.sprite.position)
          dummy.position.y += 1.5
          dummy.rotation.set(0, cloud.phase * 0.5, 0)
          dummy.scale.set(width * 0.35, width * 0.2, width * 0.27)
          dummy.updateMatrix()
          puffs.setMatrixAt(cloud.puffIndex, dummy.matrix)
          puffs.setColorAt(cloud.puffIndex, cloud.sprite.material.color)
        }
      }
    }
    puffs.visible = visiblePuffs
    puffOpacity.needsUpdate = true
    puffs.instanceMatrix.needsUpdate = true
    if (puffs.instanceColor) puffs.instanceColor.needsUpdate = true
    if (hurricanes) {
      for (const [id, hurricane] of hurricanes) {
        let effect = hurricaneClouds.get(id)
        if (!effect) {
          effect = createHurricaneClouds(scene)
          hurricaneClouds.set(id, effect)
        }
        effect.update(hurricane, time, hurricanes, id, x, z)
      }
    }
    for (const [id, effect] of hurricaneClouds) {
      if (!hurricanes?.has(id)) {
        effect.dispose()
        hurricaneClouds.delete(id)
      }
    }
  }

  function dispose(): void {
    for (const cloud of clouds) {
      scene.remove(cloud.sprite)
      cloud.sprite.material.dispose()
    }
    texture.dispose()
    scene.remove(puffs)
    puffs.dispose()
    puffs.geometry.dispose()
    puffMaterial.dispose()
    for (const effect of hurricaneClouds.values()) effect.dispose()
    hurricaneClouds.clear()
  }

  return { update, dispose }
}
