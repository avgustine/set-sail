export type RainContext = Pick<
  CanvasRenderingContext2D,
  'save' | 'restore' | 'beginPath' | 'moveTo' | 'lineTo' | 'stroke' | 'strokeStyle' | 'lineWidth'
>

export interface RainCloudAnchor {
    x: number
    y: number
    size: number
    density: number
    seed: number
}

function wrap(value: number, size: number): number {
  return ((value % size) + size) % size
}

function rainRandom(index: number, salt: number): number {
  const value = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453
  return value - Math.floor(value)
}

export function drawCloudRain2D(
    context: RainContext,
    width: number,
    height: number,
    clouds: readonly RainCloudAnchor[],
    wind: readonly [number, number],
    windStrength: number,
    time: number,
): void {
    if (width <= 0 || height <= 0) return

    let remainingDrops = 220
    for (const cloud of clouds) {
        if (remainingDrops <= 0) break
        if (cloud.density <= 0.15 || cloud.size <= 0) continue

        const curtainWidth = Math.max(24, cloud.size * 0.72)
        const fallSpan = Math.max(64, cloud.size * 1.15)
        const dropCount = Math.min(18, remainingDrops, Math.round(cloud.density * 4))
        if (dropCount <= 0) continue

        context.save()
        context.beginPath()
        for (let drop = 0; drop < dropCount; drop++) {
            const index = cloud.seed * 23 + drop
            const phase = rainRandom(index, 4) * fallSpan
            const age = wrap(time * 180 + phase, fallSpan)
            const opacity = Math.min(1, age / 12, (fallSpan - age) / 18)
            if (opacity < 0.08) continue

            const x = cloud.x + (rainRandom(index, 5) - 0.5) * curtainWidth +
                wind[0] * age * 0.16 * windStrength
            const y = cloud.y + cloud.size * 0.22 + age
            const length = 6 + rainRandom(index, 6) * 7
            const slant = length * 0.4 * windStrength
            context.moveTo(x, y)
            context.lineTo(x - wind[0] * slant, y + length + wind[1] * length * 0.1)
        }
        context.strokeStyle = `rgba(220, 240, 248, ${Math.min(0.52, 0.22 + cloud.density * 0.06)})`
        context.lineWidth = 0.85
        context.stroke()
        context.restore()
        remainingDrops -= dropCount
    }
}

function drawLayer(
  context: RainContext,
  count: number,
  startIndex: number,
  width: number,
  height: number,
  time: number,
  wind: readonly [number, number],
  windStrength: number,
  gust: number,
  fallSpeed: number,
  minLength: number,
  lengthRange: number,
  opacity: number,
  lineWidth: number,
  salt: number,
): void {
  if (count <= 0) return

  context.save()
  context.beginPath()
  for (let offset = 0; offset < count; offset++) {
    const index = startIndex + offset
    const variation = rainRandom(index, salt)
    const length = minLength + variation * lengthRange
    const phase = variation * Math.PI * 2
    const windDrift = time * wind[0] * fallSpeed * 0.55 * windStrength
    const lateralSway = Math.sin(time * 0.43 + phase) * 4 * windStrength
    const verticalSway = Math.sin(time * 0.65 + phase) * 2.5
    const x = wrap(index * 151.7 + windDrift + lateralSway, width)
    const y = wrap(index * 93.1 + time * fallSpeed + verticalSway, height)
    const slant = length * 0.42 * windStrength * gust
    context.moveTo(x, y)
    context.lineTo(
      x - wind[0] * slant,
      y + length + wind[1] * length * 0.12 * windStrength,
    )
  }
  context.strokeStyle = `rgba(213, 235, 245, ${opacity})`
  context.lineWidth = lineWidth
  context.stroke()
  context.restore()
}

export function drawRain2D(
  context: RainContext,
  width: number,
  height: number,
  rainDensity: number,
  wind: readonly [number, number],
  windStrength: number,
  time: number,
): void {
  if (rainDensity <= 0 || width <= 0 || height <= 0) return

  const dropCount = Math.min(220, Math.round(rainDensity * 55))
  if (dropCount <= 0) return

  const farCount = Math.ceil(dropCount * 0.58)
  const gust = 0.76 + 0.24 * (0.5 + 0.5 * Math.sin(time * 0.65))
  drawLayer(
    context, farCount, 0, width, height, time, wind, windStrength, gust,
    185, 7, 5, Math.min(0.34, 0.14 + rainDensity * 0.045), 0.65, 1,
  )
  drawLayer(
    context, dropCount - farCount, farCount, width, height, time, wind, windStrength, gust,
    320, 15, 9, Math.min(0.68, 0.36 + rainDensity * 0.1), rainDensity > 1.5 ? 1.2 : 0.95, 2,
  )
}