export interface WeatherFrame {
  x: number
  z: number
  time: number
  weatherTime: number
}

export interface WeatherEffect {
  update(frame: WeatherFrame): void
  dispose(): void
}
