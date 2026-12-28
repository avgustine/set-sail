import * as THREE from 'three'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import { attribute } from 'three/tsl'
import { createCloudPuffs } from './cloud-puffs.ts'
import type { HurricaneSampler, WeatherSampler } from './conditions.ts'
import { createHurricaneClouds } from './hurricane-clouds.ts'
import { hurricaneFieldAt } from './hurricane-field.ts'
import type { WeatherEffect, WeatherFrame } from './types.ts'

const weatherSampleInterval = 0.1

export function createClouds(
  scene: THREE.Scene, sampleWeather: WeatherSampler, sampleHurricane?: HurricaneSampler, camera?: THREE.Camera,
): WeatherEffect {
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
  const clouds: {
    x: number; z: number; phase: number; extra: boolean; width: number
    renderX: number; renderY: number; renderZ: number; opacity: number
    red: number; green: number; blue: number
  }[] = []
  const visibleClouds: typeof clouds = []
  const hurricaneClouds = new Map<string, ReturnType<typeof createHurricaneClouds>>()
  let lastWeatherSample = Number.NEGATIVE_INFINITY

  const cloudRadius = 8
  const gridSize = (cloudRadius * 2 + 1) * 18
  const gridCount = (cloudRadius * 2 + 1) ** 2
  const spriteCount = gridCount * 2
  const cloudGeometry = new THREE.PlaneGeometry(1, 1)
  const cloudOpacity = new THREE.InstancedBufferAttribute(new Float32Array(spriteCount), 1)
  cloudOpacity.setUsage(THREE.DynamicDrawUsage)
  cloudGeometry.setAttribute('cloudOpacity', cloudOpacity)
  const cloudMaterial = new MeshBasicNodeMaterial({
    map: texture, transparent: true, depthWrite: false, vertexColors: true,
  })
  cloudMaterial.opacityNode = attribute('cloudOpacity', 'float')
  const cloudBatch = new THREE.InstancedMesh(cloudGeometry, cloudMaterial, spriteCount)
  cloudBatch.name = 'weather-cloud-sprites'
  cloudBatch.frustumCulled = false
  cloudBatch.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  scene.add(cloudBatch)

  const { mesh: puffs, material: puffMaterial, opacity: puffOpacity } = createCloudPuffs(gridCount)
  const dummy = new THREE.Object3D()
  const defaultCameraQuaternion = new THREE.Quaternion()
  const cloudColor = new THREE.Color()
  puffs.name = 'weather-cloud-puffs'
  puffs.frustumCulled = false
  puffs.visible = false
  puffs.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  puffOpacity.setUsage(THREE.DynamicDrawUsage)
  puffMaterial.opacity = 0.65
  scene.add(puffs)
  for (let row = -cloudRadius; row <= cloudRadius; row++) {
    for (let column = -cloudRadius; column <= cloudRadius; column++) {
      const phase = (row + 4) * 2.3 + (column + 4) * 1.7
      const x = column * 18 + Math.sin(phase) * 4
      const z = row * 18 + Math.cos(phase * 1.2) * 4
      for (const extra of [false, true]) {
        const width = (extra ? 16 : 7) + (Math.sin(phase * 1.4) + 1) * 2
        const cloudX = x + (extra ? 9 : 0)
        const cloudZ = z + (extra ? 9 : 0)
        clouds.push({
          x: cloudX, z: cloudZ, phase, extra, width,
          renderX: 0, renderY: 0, renderZ: 0, opacity: 0, red: 1, green: 1, blue: 1,
        })
      }
    }
  }

  const cameraDirection = new THREE.Vector3()

  function update({ x, z, weatherTime: time }: WeatherFrame): void {
    const hurricanes = sampleHurricane?.()
    const refreshWeather = time < lastWeatherSample || time - lastWeatherSample >= weatherSampleInterval
    visibleClouds.length = 0
    puffMaterial.focus.set(x, z)
    for (const cloud of clouds) {
      const shiftX = Math.round((x - cloud.x) / gridSize) * gridSize
      const shiftZ = Math.round((z - cloud.z) / gridSize) * gridSize
      const cloudX = cloud.x + shiftX + Math.sin(time * 0.04 + cloud.phase) * 3
      const cloudZ = cloud.z + shiftZ + Math.cos(time * 0.03 + cloud.phase) * 2
      if (refreshWeather) {
        const conditions = sampleWeather(cloudX, cloudZ, time)
        let opacity = cloud.extra
          ? conditions.cloudDensity * 0.76
          : conditions.cloudiness * 0.48 + conditions.cloudDensity * 0.2
        if (hurricanes?.size) {
          const { storm } = hurricaneFieldAt(hurricanes.values(), cloudX, cloudZ)
          opacity *= 1 - storm * 0.85
        }
        cloud.opacity = opacity
        cloud.red = conditions.cloudRed
        cloud.green = conditions.cloudGreen
        cloud.blue = conditions.cloudBlue
      }
      if (cloud.opacity <= 0.001) continue

      cloud.renderX = cloudX
      cloud.renderY = (cloud.extra ? 10 : 9) + Math.sin(cloud.phase) * 1.5
      cloud.renderZ = cloudZ
      visibleClouds.push(cloud)
    }
    if (refreshWeather) lastWeatherSample = time

    if (camera && visibleClouds.length > 1) {
      camera.updateMatrixWorld()
      camera.getWorldDirection(cameraDirection)
      const { x: cameraX, y: cameraY, z: cameraZ } = camera.position
      visibleClouds.sort((a, b) => {
        const depthA = (a.renderX - cameraX) * cameraDirection.x +
          (a.renderY - cameraY) * cameraDirection.y + (a.renderZ - cameraZ) * cameraDirection.z
        const depthB = (b.renderX - cameraX) * cameraDirection.x +
          (b.renderY - cameraY) * cameraDirection.y + (b.renderZ - cameraZ) * cameraDirection.z
        return depthB - depthA
      })
    }

    let visibleSpriteCount = 0
    let visiblePuffCount = 0
    for (const cloud of visibleClouds) {
      cloudColor.setRGB(cloud.red, cloud.green, cloud.blue)
      dummy.position.set(cloud.renderX, cloud.renderY, cloud.renderZ)
      dummy.quaternion.copy(camera?.quaternion ?? defaultCameraQuaternion)
      dummy.scale.set(cloud.width, cloud.width / 2, 1)
      dummy.updateMatrix()
      cloudBatch.setMatrixAt(visibleSpriteCount, dummy.matrix)
      cloudBatch.setColorAt(visibleSpriteCount, cloudColor)
      cloudOpacity.setX(visibleSpriteCount, cloud.opacity)
      visibleSpriteCount++

      if (!cloud.extra) {
        puffOpacity.setX(visiblePuffCount, cloud.opacity)
        dummy.position.y += 1.5
        dummy.rotation.set(0, cloud.phase * 0.5, 0)
        dummy.scale.set(cloud.width * 0.35, cloud.width * 0.2, cloud.width * 0.27)
        dummy.updateMatrix()
        puffs.setMatrixAt(visiblePuffCount, dummy.matrix)
        puffs.setColorAt(visiblePuffCount, cloudColor)
        visiblePuffCount++
      }
    }
    cloudBatch.count = visibleSpriteCount
    cloudBatch.visible = visibleSpriteCount > 0
    cloudOpacity.needsUpdate = true
    cloudBatch.instanceMatrix.needsUpdate = true
    if (cloudBatch.instanceColor) {
      if (cloudBatch.instanceColor.usage !== THREE.DynamicDrawUsage) {
        cloudBatch.instanceColor.setUsage(THREE.DynamicDrawUsage)
      }
      cloudBatch.instanceColor.needsUpdate = true
    }
    puffs.count = visiblePuffCount
    puffs.visible = visiblePuffCount > 0
    puffOpacity.needsUpdate = true
    puffs.instanceMatrix.needsUpdate = true
    if (puffs.instanceColor) {
      if (puffs.instanceColor.usage !== THREE.DynamicDrawUsage) {
        puffs.instanceColor.setUsage(THREE.DynamicDrawUsage)
      }
      puffs.instanceColor.needsUpdate = true
    }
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
    scene.remove(cloudBatch)
    cloudBatch.dispose()
    cloudGeometry.dispose()
    cloudMaterial.dispose()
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
