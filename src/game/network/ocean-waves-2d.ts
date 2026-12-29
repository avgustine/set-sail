export function smoothSeaValue(current: number, target: number, deltaSeconds: number, response = 3): number {
    const safeDelta = Math.max(0, Math.min(deltaSeconds, 0.1))
    const blend = 1 - Math.exp(-response * safeDelta)
    return current + (target - current) * blend
}

export function seaRoughness(distribution: ReadonlyMap<string, number>, hurricaneSeverity: number): number {
  const overcast = distribution.get('overcast') ?? 0
  const rain = distribution.get('rain') ?? 0
  const thunderstorm = distribution.get('thunderstorm') ?? 0
  return Math.max(0, Math.min(1, overcast * 0.12 + rain * 0.52 + thunderstorm * 0.85 + hurricaneSeverity * 0.5))
}

export function shipWaveMotion(x: number, z: number, timeSeconds: number, roughness: number) {
  const strength = Math.max(0, Math.min(1, roughness))
  const swell = Math.sin(x * 0.11 + z * 0.075 - timeSeconds * 1.15)
  const crossSwell = Math.sin(x * -0.07 + z * 0.14 - timeSeconds * 0.8)
  return {
    lift: (swell * 0.7 + crossSwell * 0.3) * (0.035 + strength * 0.26),
    roll: (swell * 0.6 - crossSwell * 0.4) * (0.012 + strength * 0.09),
  }
}