import * as THREE from 'three'
import { createClouds } from './clouds.ts'
import type { WeatherAppearanceSampler, WeatherConditions, WeatherSampler } from './conditions.ts'
import { mixWeatherAppearance } from './profiles.ts'
import { createRain } from './rain.ts'
import type { WeatherEffect, WeatherFrame } from './types.ts'

export function createWeather(
  scene: THREE.Scene, ambient: THREE.HemisphereLight, sunlight: THREE.DirectionalLight,
  sampleWeather: WeatherSampler, sampleAppearance: WeatherAppearanceSampler,
) {
  const background = mixWeatherAppearance(new Map([['sunny', 1]])).sky
  scene.background = background
  const effects: WeatherEffect[] = [createClouds(scene, sampleWeather), createRain(scene, sampleWeather)]

  function update(frame: WeatherFrame): WeatherConditions {
    const conditions = sampleWeather(frame.x, frame.z, frame.weatherTime)
    const appearance = sampleAppearance(frame.x, frame.z)
    background.copy(appearance.sky)
    ambient.color.copy(appearance.ambientColor)
    ambient.groundColor.copy(appearance.groundColor)
    ambient.intensity = appearance.ambientIntensity
    sunlight.color.copy(appearance.sunlightColor)
    sunlight.intensity = appearance.sunlightIntensity
    for (const effect of effects) effect.update(frame)
    return conditions
  }

  return { update }
}
