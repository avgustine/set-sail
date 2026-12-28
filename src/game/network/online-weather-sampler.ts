import { hurricaneFieldAt, smoothstep } from '../weather/hurricane-field.ts'
import type { HurricaneState } from '../weather/conditions.ts'
import type { OceanWeather } from './ocean'

const validWindDirections = new Set(['calm', 'n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'])
const supportedWeather = new Set(['sunny', 'overcast', 'rain', 'thunderstorm'])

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

export function createOnlineWeatherSampler() {
  let currentHurricanes = new Map<string, Readonly<HurricaneState>>()
  let sampleDistribution: (x: number, z: number) => Map<string, number> = () => {
    throw new Error('Server weather has not been received')
  }

  function update(weather: OceanWeather): void {
    if (!Number.isFinite(weather.zoneSize) || weather.zoneSize <= 0 ||
        !Number.isInteger(weather.seed) || weather.seed < 0 || weather.seed > 0xffffffff ||
        !Number.isInteger(weather.previousSeed) || weather.previousSeed < 0 || weather.previousSeed > 0xffffffff ||
        !Number.isFinite(weather.progress) || weather.progress < 0 || weather.progress > 1 ||
        !validWindDirections.has(weather.windDirection) || !Number.isFinite(weather.windSpeedMS) ||
        (weather.windDirection === 'calm' ? weather.windSpeedMS !== 0 : weather.windSpeedMS < 1) ||
        !weather.hurricanes || typeof weather.hurricanes[Symbol.iterator] !== 'function') {
      throw new Error('Invalid weather snapshot from server')
    }

    const hurricanes = new Map<string, HurricaneState>()
    for (const [id, hurricane] of weather.hurricanes) {
      if (typeof id !== 'string' || !hurricane ||
          !Number.isFinite(hurricane.x) || !Number.isFinite(hurricane.z) ||
          !Number.isFinite(hurricane.eyeRadius) || hurricane.eyeRadius <= 0 ||
          !Number.isFinite(hurricane.wallRadius) || hurricane.wallRadius < hurricane.eyeRadius ||
          !Number.isFinite(hurricane.outerRadius) || hurricane.outerRadius <= hurricane.wallRadius ||
          !Number.isFinite(hurricane.phase) || !Number.isFinite(hurricane.angularVelocity) ||
          !Number.isInteger(hurricane.category) || hurricane.category < 1 || hurricane.category > 5) {
        throw new Error('Invalid hurricane snapshot from server')
      }
      hurricanes.set(id, {
        x: hurricane.x, z: hurricane.z, eyeRadius: hurricane.eyeRadius, wallRadius: hurricane.wallRadius,
        outerRadius: hurricane.outerRadius, phase: hurricane.phase, angularVelocity: hurricane.angularVelocity,
        category: hurricane.category,
      })
    }

    const weights = [...weather.weights]
    for (const [name, weight] of weights) {
      if (!Number.isFinite(weight) || weight < 0 || weight > 1) {
        throw new Error(`Invalid weather weight: ${name}`)
      }
      if (weight > 0 && !supportedWeather.has(name)) {
        throw new Error(`Unsupported server weather: ${name}`)
      }
    }
    const activeWeights = weights.filter(([, weight]) => weight > 0).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
    const total = activeWeights.reduce((sum, [, weight]) => sum + weight, 0)
    if (total <= 0) throw new Error('Server weather must contain a positive weight')

    const { zoneSize, previousSeed, seed } = weather
    const transition = smoothstep(weather.progress)
    const nextSampleDistribution = (x: number, z: number) => {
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
      if (hurricanes.size > 0) {
        const { eye, storm, background } = hurricaneFieldAt(hurricanes.values(), x, z)
        if (eye !== 0 || storm !== 0) {
          for (const [name, weight] of result) {
            if (background === 0) result.delete(name)
            else result.set(name, weight * background)
          }
          if (eye > 0) result.set('sunny', (result.get('sunny') ?? 0) + eye)
          if (storm > 0) result.set('thunderstorm', (result.get('thunderstorm') ?? 0) + storm)
        }
      }
      return result
    }

    sampleDistribution = nextSampleDistribution
    currentHurricanes = hurricanes
  }

  return {
    update,
    distributionAt: (x: number, z: number) => sampleDistribution(x, z),
    hurricanes: () => currentHurricanes,
    severityAt: (x: number, z: number) =>
      currentHurricanes.size === 0 ? 0 : hurricaneFieldAt(currentHurricanes.values(), x, z).severity,
  }
}
