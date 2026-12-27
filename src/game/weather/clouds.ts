import * as THREE from 'three'
import { WORLD_HALF_SIZE } from '../simulation.ts'
import { sampleWeatherAt, type WeatherSampler } from './conditions.ts'
import type { WeatherEffect, WeatherFrame } from './types.ts'

export function createClouds(scene: THREE.Scene, followPlayer = false, sampleWeather: WeatherSampler = sampleWeatherAt): WeatherEffect {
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
  const clouds: { sprite: THREE.Sprite; x: number; z: number; phase: number }[] = []

  const cloudRadius = Math.ceil(WORLD_HALF_SIZE / 18) + 1
  const gridSize = (cloudRadius * 2 + 1) * 18
  for (let row = -cloudRadius; row <= cloudRadius; row++) {
    for (let column = -cloudRadius; column <= cloudRadius; column++) {
      const phase = (row + 4) * 2.3 + (column + 4) * 1.7
      const x = column * 18 + Math.sin(phase) * 4
      const z = row * 18 + Math.cos(phase * 1.2) * 4
      const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, opacity: 0 })
      const sprite = new THREE.Sprite(material)
      const width = 7 + (Math.sin(phase * 1.4) + 1) * 2
      sprite.scale.set(width, width / 2, 1)
      sprite.position.set(x, 9 + Math.sin(phase) * 1.5, z)
      scene.add(sprite)
      clouds.push({ sprite, x, z, phase })
    }
  }

  function update({ x, z, weatherTime: time }: WeatherFrame): void {
    for (const cloud of clouds) {
      const shiftX = followPlayer ? Math.round((x - cloud.x) / gridSize) * gridSize : 0
      const shiftZ = followPlayer ? Math.round((z - cloud.z) / gridSize) * gridSize : 0
      cloud.sprite.position.x = cloud.x + shiftX + Math.sin(time * 0.04 + cloud.phase) * 3
      cloud.sprite.position.z = cloud.z + shiftZ + Math.cos(time * 0.03 + cloud.phase) * 2
      cloud.sprite.material.opacity = sampleWeather(cloud.sprite.position.x, cloud.sprite.position.z, time).cloudiness * 0.48
    }
  }

  return { update }
}
