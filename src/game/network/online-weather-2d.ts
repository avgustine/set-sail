import { createOnlineWeatherSampler } from './online-weather-sampler.ts'
import { seaRoughness } from './ocean-waves-2d.ts'
import { drawCloudRain2D, drawRain2D, type RainCloudAnchor } from './online-rain-2d.ts'
import type { OceanLightningStrike, OceanWeather } from './ocean'
import { getWindVector } from './wind.ts'

interface WeatherCamera {
  x: number
  z: number
}

interface LightningEffect extends OceanLightningStrike {
  startedAt: number
}

interface HurricanePhaseObservation {
  phase: number
  angularVelocity: number
  observedAt: number
}

const cloudCellSize = 34
const cloudSpriteVariantCount = 8
const cloudSpriteWidth = 192
const cloudSpriteHeight = 112
const lightningBoltDuration = 420
const lightningMarkerDuration = 1050

function wrap(value: number, size: number): number {
  return ((value % size) + size) % size
}

export function lightningBoltIntersectsViewport(
  x: number,
  y: number,
  pixelsPerUnit: number,
  width: number,
  height: number,
): boolean {
  const horizontalExtent = pixelsPerUnit * 0.85
  const boltTop = y - pixelsPerUnit * 6
  return x + horizontalExtent >= 0 && x - horizontalExtent <= width && boltTop <= height && y >= 0
}

function cloudRandom(column: number, row: number, salt: number): number {
  let value = (Math.imul(column, 0x9e3779b1) ^ Math.imul(row, 0x85ebca77) ^ salt) >>> 0
  value = Math.imul(value ^ (value >>> 16), 0x7feb352d)
  value = Math.imul(value ^ (value >>> 15), 0x846ca68b)
  return ((value ^ (value >>> 16)) >>> 0) / 0x100000000
}

export function cloudVariantForCell(column: number, row: number): number {
  return Math.floor(cloudRandom(column, row, 7) * cloudSpriteVariantCount)
}

export function cloudPuffScale(time: number, phase: number, amplitude: number): number {
  return 1 + Math.sin(time * 0.62 + phase) * amplitude
}

export function cloudSpriteOpacity(
  cloudiness: number,
  variation: number,
  isStormCloud: boolean,
  hurricaneField: number,
): number {
  const baseOpacity = isStormCloud ? 0.46 : 0.28
  const cloudBoost = Math.min(1, Math.max(0, cloudiness)) * 0.25
  const variationBoost = Math.min(1, Math.max(0, variation)) * 0.06
  const hurricaneBoost = isStormCloud ? Math.min(1, Math.max(0, hurricaneField)) * 0.08 : 0
  return Math.min(0.82, baseOpacity + cloudBoost + variationBoost + hurricaneBoost)
}

export function cloudPuffLayout(
  variant: number,
  puff: number,
  puffCount: number,
): { x: number, y: number, radius: number } {
  const progress = (puff + 0.5) / puffCount
  const envelope = Math.sin(progress * Math.PI)
  const radius = Math.min(
    46,
    19 + envelope * (14 + cloudRandom(variant, puff, 4) * 11) + cloudRandom(variant, puff, 5) * 8,
  )
  const rawX = 18 + progress * 156 + (cloudRandom(variant, puff, 1) - 0.5) * 13
  const rawY = 76 - envelope * (24 + cloudRandom(variant, puff, 2) * 17) +
    (cloudRandom(variant, puff, 3) - 0.5) * 10
  const padding = 5.25

  return {
    x: Math.max(radius + padding, Math.min(cloudSpriteWidth - radius - padding, rawX)),
    y: Math.max(radius + padding, Math.min(cloudSpriteHeight - radius - padding, rawY)),
    radius,
  }
}

function createCloudSprite(storm: boolean, variant: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = cloudSpriteWidth
  canvas.height = cloudSpriteHeight
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Failed to initialize 2D cloud sprite')

  const puffCount = 4 + Math.floor(cloudRandom(variant, 0, 9) * 4)
  for (let puff = 0; puff < puffCount; puff++) {
    const { x, y, radius } = cloudPuffLayout(variant, puff, puffCount)
    const gradient = context.createRadialGradient(x, y, radius * 0.08, x, y, radius)
    if (storm) {
      gradient.addColorStop(0, 'rgba(128, 145, 158, 0.88)')
      gradient.addColorStop(0.52, 'rgba(98, 116, 130, 0.72)')
      gradient.addColorStop(1, 'rgba(79, 98, 112, 0.02)')
    } else {
      gradient.addColorStop(0, 'rgba(255, 255, 255, 0.92)')
      gradient.addColorStop(0.48, 'rgba(231, 241, 247, 0.76)')
      gradient.addColorStop(1, 'rgba(214, 230, 240, 0.02)')
    }
    context.fillStyle = gradient
    context.fillRect(x - radius, y - radius, radius * 2, radius * 2)
  }
  return canvas
}

function drawCloudSprite(
  context: CanvasRenderingContext2D,
  sprite: HTMLCanvasElement,
  x: number,
  y: number,
  width: number,
  height: number,
  rotation: number,
  opacity: number,
  puffScale: number,
): void {
  context.save()
  context.translate(x, y)
  context.rotate(rotation)
  context.globalAlpha = opacity
  context.drawImage(
    sprite,
    -width * puffScale / 2,
    -height * puffScale / 2,
    width * puffScale,
    height * puffScale,
  )
  context.restore()
}

function drawLightningImpact(
  context: CanvasRenderingContext2D,
  effect: LightningEffect,
  x: number,
  y: number,
  pixelsPerUnit: number,
  age: number,
): void {
  const isShipHit = effect.targetId !== null
  const color = isShipHit ? '255, 239, 167' : '177, 239, 255'
  const fade = 1 - age / lightningMarkerDuration

  context.save()
  for (const delay of [0, 115]) {
    const progress = Math.max(0, age - delay) / 760
    if (progress >= 1) continue
    context.globalAlpha = (1 - progress) * fade
    context.beginPath()
    context.arc(x, y, pixelsPerUnit * (0.25 + progress * 1.65), 0, Math.PI * 2)
    context.strokeStyle = `rgba(${color}, 0.92)`
    context.lineWidth = Math.max(1.5, pixelsPerUnit * (0.14 - progress * 0.07))
    context.stroke()
  }

  context.globalAlpha = fade
  context.beginPath()
  context.arc(x, y, Math.max(2.5, pixelsPerUnit * 0.2), 0, Math.PI * 2)
  context.fillStyle = '#ffffff'
  context.fill()
  context.beginPath()
  context.arc(x, y, Math.max(5, pixelsPerUnit * 0.42), 0, Math.PI * 2)
  context.strokeStyle = `rgba(${color}, 0.9)`
  context.lineWidth = Math.max(1.2, pixelsPerUnit * 0.1)
  context.stroke()

  if (!isShipHit) {
    const splashProgress = Math.min(1, age / 520)
    context.globalAlpha = fade * (1 - splashProgress)
    context.beginPath()
    for (let particle = 0; particle < 8; particle++) {
      const angle = particle * Math.PI / 4 + age * 0.001
      const innerRadius = pixelsPerUnit * (0.25 + splashProgress * 0.35)
      const outerRadius = pixelsPerUnit * (0.5 + splashProgress * 0.95)
      context.moveTo(x + Math.cos(angle) * innerRadius, y + Math.sin(angle) * innerRadius)
      context.lineTo(x + Math.cos(angle) * outerRadius, y + Math.sin(angle) * outerRadius)
    }
    context.strokeStyle = `rgba(${color}, 0.95)`
    context.lineWidth = Math.max(1.2, pixelsPerUnit * 0.09)
    context.stroke()
  }
  context.restore()
}

export function getWeatherStrength2D(distribution: ReadonlyMap<string, number>, severity: number) {
  const sunny = distribution.get('sunny') ?? 0
  const rain = distribution.get('rain') ?? 0
  const thunderstorm = distribution.get('thunderstorm') ?? 0
  return {
    cloudiness: Math.max(0, 1 - sunny),
    darkness: thunderstorm * 0.2 + severity * 0.15,
    rainDensity: rain + thunderstorm * 2.5 + severity * 1.5,
  }
}

export function createOnlineWeather2D() {
  const sampler = createOnlineWeatherSampler()
  const lightningEffects: LightningEffect[] = []
  const hurricanePhases = new Map<string, HurricanePhaseObservation>()
  const cloudSprites = Array.from(
    { length: cloudSpriteVariantCount },
    (_, variant) => createCloudSprite(false, variant),
  )
  const stormCloudSprites = Array.from(
    { length: cloudSpriteVariantCount },
    (_, variant) => createCloudSprite(true, variant),
  )
  let weather: OceanWeather | undefined

  function update(snapshot: OceanWeather): void {
    sampler.update(snapshot)
    weather = snapshot
  }

  function lightningStrike(event: OceanLightningStrike, now: number): void {
    lightningEffects.push({ ...event, startedAt: now })
    if (lightningEffects.length > 12) lightningEffects.shift()
  }

  function draw(
    context: CanvasRenderingContext2D,
    camera: WeatherCamera,
    pixelsPerUnit: number,
    width: number,
    height: number,
    now: number,
  ): void {
    if (!weather || width <= 0 || height <= 0) return

    const distribution = sampler.distributionAt(camera.x, camera.z)
    const severity = sampler.severityAt(camera.x, camera.z)
    const { cloudiness, darkness, rainDensity } = getWeatherStrength2D(distribution, severity)
    const tintOpacity = Math.min(0.38, cloudiness * 0.1 + darkness * 0.35)

    if (tintOpacity > 0) {
      context.fillStyle = `rgba(15, 25, 40, ${tintOpacity})`
      context.fillRect(0, 0, width, height)
    }

    const time = now / 1000
    const wind = getWindVector(weather.windDirection)
    const windStrength = Math.min(1.5, weather.windSpeedMS / 12)
    const driftX = wind[0] * windStrength * time * 0.65
    const driftZ = wind[1] * windStrength * time * 0.65
    const left = Math.floor((camera.x - width / (2 * pixelsPerUnit) - driftX) / cloudCellSize) - 1
    const right = Math.ceil((camera.x + width / (2 * pixelsPerUnit) - driftX) / cloudCellSize) + 1
    const top = Math.floor((camera.z - height / (2 * pixelsPerUnit) - driftZ) / cloudCellSize) - 1
    const bottom = Math.ceil((camera.z + height / (2 * pixelsPerUnit) - driftZ) / cloudCellSize) + 1
    const activeHurricanes = sampler.hurricanes()
    const rainClouds: RainCloudAnchor[] = []

    for (let row = top; row <= bottom; row++) {
      for (let column = left; column <= right; column++) {
        const random = cloudRandom(column, row, 1)
        const x = (column + 0.25 + random * 0.5) * cloudCellSize + driftX
        const z = (row + 0.25 + cloudRandom(column, row, 2) * 0.5) * cloudCellSize + driftZ
        const distributionAtCloud = sampler.distributionAt(x, z)
        const hurricaneField = activeHurricanes.size > 0 ? sampler.severityAt(x, z) : 0
        const cloudStrength = getWeatherStrength2D(distributionAtCloud, hurricaneField)
        const cloudinessAtCloud = cloudStrength.cloudiness
        if (cloudinessAtCloud < 0.08) continue

        const stormWeight = distributionAtCloud.get('thunderstorm') ?? 0
        const isStormCloud = stormWeight > 0.24 || hurricaneField > 0.18
        const opacity = cloudSpriteOpacity(cloudinessAtCloud, random, isStormCloud, hurricaneField)
        const size = (24 + cloudRandom(column, row, 3) * 22) * pixelsPerUnit
        const screenX = width / 2 + (x - camera.x) * pixelsPerUnit
        const screenY = height / 2 + (z - camera.z) * pixelsPerUnit
        if (cloudStrength.rainDensity > 0.15) {
          rainClouds.push({
            x: screenX,
            y: screenY,
            size,
            density: cloudStrength.rainDensity,
            seed: column * 4096 + row,
          })
        }
        const variant = cloudVariantForCell(column, row)
        const sprite = isStormCloud ? stormCloudSprites[variant]! : cloudSprites[variant]!
        const puffPhase = cloudRandom(column, row, 8) * Math.PI * 2
        const puffAmplitude = isStormCloud ? 0.075 : 0.045
        const puffScale = cloudPuffScale(time, puffPhase, puffAmplitude)
        drawCloudSprite(
          context,
          sprite,
          screenX,
          screenY,
          size,
          size * 0.58,
          Math.sin(time * 0.08 + random * Math.PI * 2) * 0.08,
          opacity * (0.94 + (puffScale - 1) * 0.65),
          puffScale,
        )
      }
    }

    drawCloudRain2D(context, width, height, rainClouds, wind, windStrength, time)

    for (const id of hurricanePhases.keys()) {
      if (!activeHurricanes.has(id)) hurricanePhases.delete(id)
    }
    for (const [id, hurricane] of activeHurricanes) {
      const x = width / 2 + (hurricane.x - camera.x) * pixelsPerUnit
      const y = height / 2 + (hurricane.z - camera.z) * pixelsPerUnit
      const outerRadius = hurricane.outerRadius * pixelsPerUnit
      if (x + outerRadius < 0 || x - outerRadius > width ||
          y + outerRadius < 0 || y - outerRadius > height) continue

      let phaseObservation = hurricanePhases.get(id)
      if (!phaseObservation || phaseObservation.phase !== hurricane.phase ||
          phaseObservation.angularVelocity !== hurricane.angularVelocity) {
        phaseObservation = {
          phase: hurricane.phase,
          angularVelocity: hurricane.angularVelocity,
          observedAt: time,
        }
        hurricanePhases.set(id, phaseObservation)
      }
      const phase = phaseObservation.phase + phaseObservation.angularVelocity *
        Math.max(0, Math.min(0.25, time - phaseObservation.observedAt))
      const eyeRadius = hurricane.eyeRadius * pixelsPerUnit
      const wallRadius = hurricane.wallRadius * pixelsPerUnit

      context.save()
      const stormGradient = context.createRadialGradient(x, y, eyeRadius, x, y, outerRadius)
      stormGradient.addColorStop(0, 'rgba(30, 43, 57, 0)')
      stormGradient.addColorStop(
        Math.min(0.99, Math.max(0.01, (wallRadius - eyeRadius) / (outerRadius - eyeRadius))),
        `rgba(22, 36, 52, ${0.22 + hurricane.category * 0.035})`,
      )
      stormGradient.addColorStop(0.78, `rgba(34, 49, 64, ${0.16 + hurricane.category * 0.02})`)
      stormGradient.addColorStop(1, 'rgba(42, 61, 75, 0)')
      context.beginPath()
      context.arc(x, y, outerRadius, 0, Math.PI * 2)
      context.fillStyle = stormGradient
      context.fill()

      const armCount = 4
      const puffsPerArm = 18
      for (let arm = 0; arm < armCount; arm++) {
        for (let puff = 0; puff < puffsPerArm; puff++) {
          const progress = puff / (puffsPerArm - 1)
          const radius = eyeRadius * 1.18 + (outerRadius * 0.96 - eyeRadius * 1.18) * progress
          const angle = phase + arm * (Math.PI * 2 / armCount) + progress * Math.PI * 1.55
          const puffX = x + Math.cos(angle) * radius
          const puffY = y + Math.sin(angle) * radius
          const puffSize = (6 + progress * 3 + cloudRandom(arm, puff, hurricane.category) * 5) *
            pixelsPerUnit
          const puffOpacity = 0.36 + hurricane.category * 0.025
          const variant = cloudVariantForCell(arm + hurricane.category * 11, puff)
          const puffPhase = angle + cloudRandom(arm, puff, hurricane.category + 5) * Math.PI * 2
          drawCloudSprite(
            context,
            stormCloudSprites[variant]!,
            puffX,
            puffY,
            puffSize,
            puffSize * 0.58,
            angle + Math.PI / 2,
            puffOpacity,
            cloudPuffScale(time, puffPhase, 0.045 + hurricane.category * 0.004),
          )
        }
      }

      const eyeGradient = context.createRadialGradient(x, y, 0, x, y, eyeRadius)
      eyeGradient.addColorStop(0, 'rgba(151, 213, 218, 0.10)')
      eyeGradient.addColorStop(1, 'rgba(151, 213, 218, 0.02)')
      context.beginPath()
      context.arc(x, y, eyeRadius, 0, Math.PI * 2)
      context.fillStyle = eyeGradient
      context.fill()

      context.beginPath()
      context.arc(x, y, outerRadius, 0, Math.PI * 2)
      context.setLineDash([8, 10])
      context.lineWidth = 2
      context.strokeStyle = 'rgba(207, 235, 239, 0.3)'
      context.stroke()
      context.setLineDash([])

      const wallMiddle = (hurricane.wallRadius + hurricane.outerRadius) * 0.5 * pixelsPerUnit
      context.beginPath()
      context.arc(x, y, wallMiddle, 0, Math.PI * 2)
      context.lineWidth = Math.max(2, (hurricane.outerRadius - hurricane.wallRadius) * pixelsPerUnit)
      context.strokeStyle = `rgba(25, 39, 59, ${0.12 + hurricane.category * 0.02})`
      context.stroke()

      context.beginPath()
      context.arc(x, y, eyeRadius, 0, Math.PI * 2)
      context.lineWidth = 2
      context.strokeStyle = 'rgba(185, 225, 225, 0.45)'
      context.stroke()

      context.restore()
    }

    drawRain2D(context, width, height, rainDensity, wind, windStrength, time)

    for (let index = lightningEffects.length - 1; index >= 0; index--) {
      const effect = lightningEffects[index]
      if (!effect) continue
      const age = now - effect.startedAt
      if (age >= lightningMarkerDuration) {
        lightningEffects.splice(index, 1)
        continue
      }

      const x = width / 2 + (effect.x - camera.x) * pixelsPerUnit
      const y = height / 2 + (effect.z - camera.z) * pixelsPerUnit
      if (age < lightningBoltDuration) {
        context.save()
        context.globalAlpha = 1 - age / lightningBoltDuration
        if (age < 75 && lightningBoltIntersectsViewport(x, y, pixelsPerUnit, width, height)) {
          context.fillStyle = `rgba(239, 250, 255, ${(1 - age / 75) * 0.28})`
          context.fillRect(0, 0, width, height)
        }
        context.beginPath()
        context.moveTo(x, y - pixelsPerUnit * 6)
        context.lineTo(x - pixelsPerUnit * 0.7, y - pixelsPerUnit * 3.5)
        context.lineTo(x + pixelsPerUnit * 0.35, y - pixelsPerUnit * 2.1)
        context.lineTo(x - pixelsPerUnit * 0.2, y)
        context.strokeStyle = '#f2fcff'
        context.lineWidth = Math.max(2, pixelsPerUnit * 0.18)
        context.stroke()
        context.restore()
      }
      drawLightningImpact(context, effect, x, y, pixelsPerUnit, age)
    }
  }

  return {
    update,
    draw,
    lightningStrike,
    roughnessAt: (x: number, z: number) => weather
      ? seaRoughness(sampler.distributionAt(x, z), sampler.severityAt(x, z))
      : 0,
    wind: () => weather ? { direction: weather.windDirection, speedMS: weather.windSpeedMS } : undefined,
  }
}
