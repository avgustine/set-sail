import type { WeatherAppearance } from './profiles.ts'

export interface WeatherConditions {
  cloudiness: number
  cloudDensity: number
  darkness: number
  raininess: number
  rainDensity: number
  waveStrength: number
  cloudRed: number
  cloudGreen: number
  cloudBlue: number
}

export type WeatherSampler = (x: number, z: number, time: number) => WeatherConditions
export type WeatherAppearanceSampler = (x: number, z: number) => WeatherAppearance

export interface HurricaneState {
  x: number
  z: number
  eyeRadius: number
  wallRadius: number
  outerRadius: number
  phase: number
  angularVelocity: number
  category: number
}

export type HurricaneSampler = () => ReadonlyMap<string, Readonly<HurricaneState>>
