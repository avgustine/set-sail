import * as THREE from 'three'
import { createWeather } from '../weather/system'
import type { HurricaneSampler, WeatherAppearanceSampler, WeatherSampler } from '../weather/conditions'
import { createCameraFollow } from './camera'
import { createWater } from './water'
import { CLIFF_OFFSET, WATERFALL_CURVE_RADIUS, createWaterfall } from './waterfall'

export function createWorld(
  renderer: { setSize(width: number, height: number): void },
  sampleWeather: WeatherSampler, sampleAppearance: WeatherAppearanceSampler,
  hurricane?: HurricaneSampler,
) {
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 250)
  camera.position.set(0, 32, 24)
  camera.lookAt(0, 0, 0)
  camera.updateMatrixWorld()
  const cameraFollow = createCameraFollow(camera)

  const ambient = new THREE.HemisphereLight(0xe4f6ff, 0x215369, 2)
  const sunlight = new THREE.DirectionalLight(0xffffff, 2)
  sunlight.position.set(-6, 30, -22)
  scene.add(ambient, sunlight)

  const waveStrength = { value: 1 }
  const water = createWater(sunlight.position, waveStrength)
  scene.add(water.mesh)
  const waterfall = createWaterfall(scene, waveStrength, sunlight.position)
  const weather = createWeather(scene, ambient, sunlight, sampleWeather, sampleAppearance, waveStrength, hurricane, camera)

  function resize(): void {
    camera.aspect = window.innerWidth / window.innerHeight
    camera.updateProjectionMatrix()
    renderer.setSize(window.innerWidth, window.innerHeight)
  }
  window.addEventListener('resize', resize)

  function updateWeather(x: number, z: number, waveTime: number, weatherTime: number): number {
    const { cloudiness, darkness, waveStrength: strength } = weather.update({ x, z, time: waveTime, weatherTime })
    waveStrength.value = strength
    water.update(waveTime, cloudiness, x, z)
    if (scene.background instanceof THREE.Color) {
      water.setHorizonColor(scene.background)
      waterfall.setHorizonColor(scene.background)
    }
    waterfall.setCloudiness(cloudiness)
    return Math.min(0.55, darkness + weather.strikeDarkness() * 0.2)
  }

  function updateBoundary(worldSize: number, x: number, z: number, time: number): void {
    water.setEdge(worldSize / 2 + CLIFF_OFFSET - WATERFALL_CURVE_RADIUS)
    waterfall.update(x, z, worldSize, time)
  }

  return {
    scene, camera, follow: cameraFollow.follow, updateWeather, updateBoundary, strike: weather.strike, waveStrength,
    dispose: () => {
      weather.dispose()
      waterfall.dispose()
      scene.remove(water.mesh)
      water.mesh.geometry.dispose()
      water.mesh.material.dispose()
      window.removeEventListener('resize', resize)
    },
  }
}
