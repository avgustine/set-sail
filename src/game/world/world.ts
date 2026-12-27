import * as THREE from 'three'
import { createWeather } from '../weather/system'
import type { WeatherAppearanceSampler, WeatherSampler } from '../weather/conditions'
import { createCameraFollow } from './camera'
import { createWater } from './water'

export function createWorld(
  renderer: THREE.WebGLRenderer, sampleWeather: WeatherSampler, sampleAppearance: WeatherAppearanceSampler,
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

  const water = createWater(sunlight.position)
  scene.add(water.mesh)
  const weather = createWeather(scene, ambient, sunlight, sampleWeather, sampleAppearance)

  function resize(): void {
    camera.aspect = window.innerWidth / window.innerHeight
    camera.updateProjectionMatrix()
    renderer.setSize(window.innerWidth, window.innerHeight)
  }
  window.addEventListener('resize', resize)

  function updateWeather(x: number, z: number, waveTime: number, weatherTime: number): void {
    const { cloudiness } = weather.update({ x, z, time: waveTime, weatherTime })
    water.update(waveTime, cloudiness, x, z)
  }

  return {
    scene, camera, follow: cameraFollow.follow, updateWeather,
    dispose: () => window.removeEventListener('resize', resize),
  }
}
