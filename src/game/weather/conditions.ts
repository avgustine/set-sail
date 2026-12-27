const zoneSpacing = 40

export interface WeatherConditions {
  cloudiness: number
  raininess: number
}

export type WeatherSampler = (x: number, z: number, time: number) => WeatherConditions

const phases = [
  [-1.4, -0.3, 1.1],
  [-1.5, 0.25, 1.5],
  [-1.1, 0.7, 2.2],
] as const

function smoothstep(value: number): number {
  const clamped = Math.max(0, Math.min(1, value))
  return clamped * clamped * (3 - 2 * clamped)
}

function zoneCloudiness(x: number, z: number, time: number): number {
  const phase = phases[z + 1]?.[x + 1] ??
    Math.sin(x * 12.9898 + z * 78.233) * Math.PI
  const cycle = Math.sin(time * 0.035 + phase)
  return smoothstep(cycle + 0.5)
}

export function cloudinessAt(x: number, z: number, time: number): number {
  const gridX = x / zoneSpacing
  const gridZ = z / zoneSpacing
  const left = Math.floor(gridX)
  const top = Math.floor(gridZ)
  const blendX = smoothstep(gridX - left)
  const blendZ = smoothstep(gridZ - top)
  const north = zoneCloudiness(left, top, time) * (1 - blendX) +
    zoneCloudiness(left + 1, top, time) * blendX
  const south = zoneCloudiness(left, top + 1, time) * (1 - blendX) +
    zoneCloudiness(left + 1, top + 1, time) * blendX
  return north * (1 - blendZ) + south * blendZ
}

function raininessForCloudiness(x: number, z: number, time: number, cloudiness: number): number {
  const clouds = smoothstep((cloudiness - 0.65) / 0.25)
  const moisture = smoothstep(0.5 + 0.5 * Math.sin(time * 0.025 + x * 0.018 + z * 0.014 + 1.2))
  return clouds * moisture
}

export function raininessAt(x: number, z: number, time: number): number {
  return raininessForCloudiness(x, z, time, cloudinessAt(x, z, time))
}

export function sampleWeatherAt(x: number, z: number, time: number): WeatherConditions {
  const cloudiness = cloudinessAt(x, z, time)
  return { cloudiness, raininess: raininessForCloudiness(x, z, time, cloudiness) }
}
