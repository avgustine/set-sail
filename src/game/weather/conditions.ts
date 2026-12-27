import type { WeatherAppearance } from './profiles.ts'

export interface WeatherConditions {
  cloudiness: number
  raininess: number
  cloudRed: number
  cloudGreen: number
  cloudBlue: number
}

export type WeatherSampler = (x: number, z: number, time: number) => WeatherConditions
export type WeatherAppearanceSampler = (x: number, z: number) => WeatherAppearance
