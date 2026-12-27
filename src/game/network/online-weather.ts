import type { WeatherConditions, WeatherSampler } from '../weather/conditions.ts'
import { getWeatherProfile, mixWeatherAppearance } from '../weather/profiles.ts'
import type { OceanWeather } from './ocean'

// Keep this calculation aligned with the server's weather snapshot algorithm.
function smoothstep(value: number): number {
  const clamped = Math.max(0, Math.min(1, value))
  return clamped * clamped * (3 - 2 * clamped)
}

function zoneRandom(seed: number, x: number, z: number): number {
  let value = (seed ^ Math.imul(x, 0x9e3779b1) ^ Math.imul(z, 0x85ebca77)) >>> 0
  value = Math.imul(value ^ (value >>> 16), 0x7feb352d)
  value = Math.imul(value ^ (value >>> 15), 0x846ca68b)
  return ((value ^ (value >>> 16)) >>> 0) / 0x100000000
}

function selectWeather(weights: readonly [string, number][], total: number, value: number): string {
  let remaining = value * total
  for (const [name, weight] of weights) {
    if (remaining < weight) return name
    remaining -= weight
  }
  throw new Error('Unable to select weather from server weights')
}

export function createOnlineWeather() {
  let sampleDistribution: (x: number, z: number) => Map<string, number> = () => {
    throw new Error('Server weather has not been received')
  }

  function update(weather: OceanWeather): void {
    if (!Number.isFinite(weather.zoneSize) || weather.zoneSize <= 0 ||
        !Number.isInteger(weather.seed) || weather.seed < 0 || weather.seed > 0xffffffff ||
        !Number.isInteger(weather.previousSeed) || weather.previousSeed < 0 || weather.previousSeed > 0xffffffff ||
        !Number.isFinite(weather.progress) || weather.progress < 0 || weather.progress > 1) {
      throw new Error('Invalid weather snapshot from server')
    }
    const weights = [...weather.weights]
    for (const [name, weight] of weights) {
      if (!Number.isFinite(weight) || weight < 0 || weight > 1) {
        throw new Error(`Invalid weather weight: ${name}`)
      }
      if (weight > 0 && !getWeatherProfile(name)) {
        throw new Error(`Unsupported server weather: ${name}`)
      }
    }
    const activeWeights = weights.filter(([, weight]) => weight > 0).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
    const total = activeWeights.reduce((sum, [, weight]) => sum + weight, 0)
    if (total <= 0) throw new Error('Server weather must contain a positive weight')
    const { zoneSize, previousSeed, seed } = weather
    const transition = smoothstep(weather.progress)

    sampleDistribution = (x, z) => {
      const gridX = x / zoneSize
      const gridZ = z / zoneSize
      const left = Math.floor(gridX)
      const top = Math.floor(gridZ)
      const blendX = smoothstep(gridX - left)
      const blendZ = smoothstep(gridZ - top)
      const result = new Map<string, number>()
      for (const [zoneX, zoneZ, spatialWeight] of [
        [left, top, (1 - blendX) * (1 - blendZ)],
        [left + 1, top, blendX * (1 - blendZ)],
        [left, top + 1, (1 - blendX) * blendZ],
        [left + 1, top + 1, blendX * blendZ],
      ] as const) {
        for (const [weatherSeed, timeWeight] of [
          [previousSeed, 1 - transition],
          [seed, transition],
        ] as const) {
          const contribution = spatialWeight * timeWeight
          if (contribution === 0) continue
          const name = selectWeather(activeWeights, total, zoneRandom(weatherSeed, zoneX, zoneZ))
          result.set(name, (result.get(name) ?? 0) + contribution)
        }
      }
      return result
    }
  }

  const sample: WeatherSampler = (x, z): WeatherConditions => {
    const distribution = sampleDistribution(x, z)
    let cloudiness = 0
    let raininess = 0
    let cloudRed = 0
    let cloudGreen = 0
    let cloudBlue = 0
    for (const [name, weight] of distribution) {
      const profile = getWeatherProfile(name)
      if (!profile) throw new Error(`Unsupported server weather: ${name}`)
      cloudiness += profile.cloudiness * weight
      raininess += profile.raininess * weight
      cloudRed += profile.cloudColor.r * weight
      cloudGreen += profile.cloudColor.g * weight
      cloudBlue += profile.cloudColor.b * weight
    }
    return { cloudiness, raininess, cloudRed, cloudGreen, cloudBlue }
  }

  return {
    update, sample,
    distributionAt: (x: number, z: number) => sampleDistribution(x, z),
    appearanceAt: (x: number, z: number) => mixWeatherAppearance(sampleDistribution(x, z)),
  }
}
