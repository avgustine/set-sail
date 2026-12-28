import * as THREE from 'three'
import { createClouds } from './clouds.ts'
import type { HurricaneSampler, WeatherAppearanceSampler, WeatherConditions, WeatherSampler } from './conditions.ts'
import { mixWeatherAppearance } from './profiles.ts'
import { createLightning } from './lightning.ts'
import { createRain } from './rain.ts'
import type { WeatherEffect, WeatherFrame } from './types.ts'
import type { WaveStrength } from '../world/waves.ts'

export function createWeather(
  scene: THREE.Scene, ambient: THREE.HemisphereLight, sunlight: THREE.DirectionalLight,
  sampleWeather: WeatherSampler, sampleAppearance: WeatherAppearanceSampler, waveStrength: WaveStrength = { value: 1 },
  hurricane?: HurricaneSampler, camera?: THREE.Camera,
) {
  const background = mixWeatherAppearance(new Map([['sunny', 1]])).sky
  scene.background = background
  const effects: WeatherEffect[] = [createClouds(scene, sampleWeather, hurricane, camera), createRain(scene, sampleWeather)]
  const lightning = createLightning(scene, waveStrength)
  let strikeDarkness = 0

  function update(frame: WeatherFrame): WeatherConditions {
    const conditions = sampleWeather(frame.x, frame.z, frame.weatherTime)
    waveStrength.value = conditions.waveStrength
    const appearance = sampleAppearance(frame.x, frame.z)
    strikeDarkness = lightning.update(frame)
    background.copy(appearance.sky)
    ambient.color.copy(appearance.ambientColor)
    ambient.groundColor.copy(appearance.groundColor)
    ambient.intensity = appearance.ambientIntensity
    sunlight.color.copy(appearance.sunlightColor)
    sunlight.intensity = appearance.sunlightIntensity
    for (const effect of effects) effect.update(frame)
    return conditions
  }

  function dispose(): void {
    for (const effect of effects) effect.dispose()
    lightning.dispose()
  }

  return { update, strike: lightning.strike, strikeDarkness: () => strikeDarkness, dispose }
}
