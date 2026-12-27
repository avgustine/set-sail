import * as THREE from 'three'
import { createClouds } from './clouds.ts'
import { sampleWeatherAt, type WeatherConditions, type WeatherSampler } from './conditions.ts'
import { createRain } from './rain.ts'
import type { WeatherEffect, WeatherFrame } from './types.ts'

export function createWeather(
  scene: THREE.Scene, ambient: THREE.HemisphereLight, sunlight: THREE.DirectionalLight, followClouds = false,
  sampleWeather: WeatherSampler = sampleWeatherAt,
) {
  const clearSky = new THREE.Color(0x86bdd0)
  const cloudySky = new THREE.Color(0x818e9a)
  const rainySky = new THREE.Color(0x5f6e7b)
  const background = clearSky.clone()
  scene.background = background
  const clearAmbient = new THREE.Color(0xe4f6ff)
  const cloudyAmbient = new THREE.Color(0xb7c9dc)
  const clearGround = new THREE.Color(0x215369)
  const cloudyGround = new THREE.Color(0x344653)
  const clearSun = new THREE.Color(0xffffff)
  const cloudySun = new THREE.Color(0xc3d1dc)
  const effects: WeatherEffect[] = [createClouds(scene, followClouds, sampleWeather), createRain(scene, sampleWeather)]

  function update(frame: WeatherFrame): WeatherConditions {
    const conditions = sampleWeather(frame.x, frame.z, frame.weatherTime)
    const { cloudiness, raininess } = conditions
    background.copy(clearSky).lerp(cloudySky, cloudiness).lerp(rainySky, raininess * 0.6)
    ambient.color.copy(clearAmbient).lerp(cloudyAmbient, cloudiness)
    ambient.groundColor.copy(clearGround).lerp(cloudyGround, cloudiness)
    ambient.intensity = THREE.MathUtils.lerp(2, 1.05, cloudiness) * (1 - raininess * 0.15)
    sunlight.color.copy(clearSun).lerp(cloudySun, cloudiness)
    sunlight.intensity = THREE.MathUtils.lerp(2, 0.5, cloudiness) * (1 - raininess * 0.3)
    for (const effect of effects) effect.update(frame)
    return conditions
  }

  return { update }
}
