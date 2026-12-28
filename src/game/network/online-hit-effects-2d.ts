import type { OceanImpact } from './ocean'
import { drawOnlineShip2D, type ShipDrawingContext, type ShipWind } from './online-ships-2d.ts'

export interface ProjectileHitEffect {
  x: number
  z: number
  startedAt: number
  targetType: OceanImpact['targetType']
  destruction?: 'sinking' | 'explosion' | null
}

export interface ShipDestructionEffect {
  targetId: string
  destruction: 'sinking' | 'explosion'
  ship: Extract<OceanImpact, { targetType: 'ship' }>['ship']
  startedAt: number
}

export const sinkingDuration = 4000
export const explosionDuration = 2200

export function getShipDestructionDuration(destruction: ShipDestructionEffect['destruction']): number {
  return destruction === 'sinking' ? sinkingDuration : explosionDuration
}

interface HitCamera {
  x: number
  z: number
}

type HitContext = Pick<
  CanvasRenderingContext2D,
  'save' | 'restore' | 'beginPath' | 'arc' | 'moveTo' | 'lineTo' | 'stroke' | 'fill'
> & Pick<CanvasRenderingContext2D, 'globalAlpha' | 'lineWidth' | 'strokeStyle' | 'fillStyle'>

export function drawProjectileHitEffects(
  context: HitContext,
  effects: ProjectileHitEffect[],
  camera: HitCamera,
  pixelsPerUnit: number,
  width: number,
  height: number,
  now: number,
): void {
  for (let index = effects.length - 1; index >= 0; index--) {
    const effect = effects[index]
    if (!effect) continue
    const lifetime = effect.destruction ? 760 : effect.targetType === 'ship' ? 500 : 360
    const progress = (now - effect.startedAt) / lifetime
    if (progress >= 1) {
      effects.splice(index, 1)
      continue
    }

    const x = width / 2 + (effect.x - camera.x) * pixelsPerUnit
    const y = height / 2 + (effect.z - camera.z) * pixelsPerUnit
    const burstScale = effect.destruction === 'explosion' ? 2.2
      : effect.destruction === 'sinking' ? 1.55
        : effect.targetType === 'ship' ? 1.15 : 0.82
    const color = effect.targetType === 'chest' ? '255, 224, 144'
      : effect.destruction === 'explosion' ? '255, 151, 77' : '255, 240, 190'

    context.save()
    context.globalAlpha = 1 - progress
    context.beginPath()
    context.arc(x, y, pixelsPerUnit * (0.2 + progress * 1.2) * burstScale, 0, Math.PI * 2)
    context.strokeStyle = `rgba(${color}, 0.95)`
    context.lineWidth = Math.max(1.5, pixelsPerUnit * 0.12)
    context.stroke()

    const sparkCount = effect.destruction === 'explosion' ? 12 : 7
    context.beginPath()
    for (let spark = 0; spark < sparkCount; spark++) {
      const angle = spark * Math.PI * 2 / sparkCount + 0.2
      const innerRadius = pixelsPerUnit * (0.18 + progress * 0.36) * burstScale
      const outerRadius = pixelsPerUnit * (0.45 + progress * 0.8) * burstScale
      context.moveTo(x + Math.cos(angle) * innerRadius, y + Math.sin(angle) * innerRadius)
      context.lineTo(x + Math.cos(angle) * outerRadius, y + Math.sin(angle) * outerRadius)
    }
    context.strokeStyle = `rgba(${color}, 0.9)`
    context.lineWidth = Math.max(1.2, pixelsPerUnit * 0.1)
    context.stroke()

    context.beginPath()
    context.arc(x, y, Math.max(2, pixelsPerUnit * (0.32 - progress * 0.2)), 0, Math.PI * 2)
    context.fillStyle = effect.targetType === 'chest' ? '#fff1be' : '#fffaf0'
    context.fill()
    context.restore()
  }
}

export function drawShipDestructionEffects(
  context: ShipDrawingContext,
  effects: ShipDestructionEffect[],
  camera: HitCamera,
  pixelsPerUnit: number,
  width: number,
  height: number,
  now: number,
  wind?: ShipWind,
): ReadonlySet<string> {
  const activeIds = new Set<string>()
  for (let index = effects.length - 1; index >= 0; index--) {
    const effect = effects[index]
    if (!effect) continue
    const duration = getShipDestructionDuration(effect.destruction)
    const progress = (now - effect.startedAt) / duration
    if (progress >= 1) {
      effects.splice(index, 1)
      continue
    }

    activeIds.add(effect.targetId)
    const x = width / 2 + (effect.ship.x - camera.x) * pixelsPerUnit
    const y = height / 2 + (effect.ship.z - camera.z) * pixelsPerUnit
    const render = { ...effect.ship, angle: effect.ship.angle + progress * 0.45 }
    if (effect.destruction === 'sinking') {
      const sinkingShip = { ...effect.ship, scale: effect.ship.scale * (1 - progress * 0.82) }
      render.x += Math.sin(progress * Math.PI) * 0.25
      render.z += progress * 0.3
      drawOnlineShip2D(
        context, effect.targetId, sinkingShip, render, camera, pixelsPerUnit, width, height,
        false, undefined, now, wind, 1 - progress,
      )
      context.save()
      context.globalAlpha = (1 - progress) * 0.5
      for (let ring = 0; ring < 2; ring++) {
        const ringProgress = (progress + ring * 0.5) % 1
        context.beginPath()
        context.arc(x, y, pixelsPerUnit * (0.25 + ringProgress * 1.1), 0, Math.PI * 2)
        context.strokeStyle = '#b7edf1'
        context.lineWidth = Math.max(1, pixelsPerUnit * 0.055)
        context.stroke()
      }
      context.restore()
      continue
    }

    const hullFade = Math.max(0, 1 - progress / 0.18)
    if (hullFade > 0) {
      drawOnlineShip2D(
        context, effect.targetId, effect.ship, render, camera, pixelsPerUnit, width, height,
        false, undefined, now, wind, hullFade,
      )
    }

    const blastProgress = Math.min(1, progress / 0.28)
    context.save()
    context.globalAlpha = 1 - progress
    context.beginPath()
    context.arc(x, y, pixelsPerUnit * (0.2 + blastProgress * 1.25), 0, Math.PI * 2)
    context.strokeStyle = '#ff9b4a'
    context.lineWidth = Math.max(1.5, pixelsPerUnit * 0.16 * (1 - blastProgress * 0.55))
    context.stroke()

    context.beginPath()
    for (let spark = 0; spark < 12; spark++) {
      const angle = spark * Math.PI / 6 + 0.2
      const distance = pixelsPerUnit * (0.2 + progress * 1.8)
      context.moveTo(x + Math.cos(angle) * distance * 0.28, y + Math.sin(angle) * distance * 0.28)
      context.lineTo(x + Math.cos(angle) * distance, y + Math.sin(angle) * distance)
    }
    context.strokeStyle = '#ffd276'
    context.lineWidth = Math.max(1.2, pixelsPerUnit * 0.09)
    context.stroke()

    for (let puff = 0; puff < 4; puff++) {
      const puffProgress = Math.min(1, progress * 1.4 + puff * 0.12)
      context.globalAlpha = (1 - progress) * (1 - puffProgress) * 0.5
      context.beginPath()
      context.arc(
        x + Math.cos(puff * Math.PI / 2) * pixelsPerUnit * puffProgress * 0.65,
        y - pixelsPerUnit * puffProgress * (0.4 + puff * 0.08),
        pixelsPerUnit * (0.16 + puffProgress * 0.24),
        0,
        Math.PI * 2,
      )
      context.fillStyle = '#68777a'
      context.fill()
    }
    context.restore()
  }
  return activeIds
}
