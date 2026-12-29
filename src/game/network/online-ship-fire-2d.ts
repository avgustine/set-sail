import { DEFAULT_SHIP_CLASS, getShipStageByIndex } from '../entities/ship-classes.ts'
import type { ShipDrawingContext } from './online-ships-2d.ts'

export function drawShipFire(
  context: ShipDrawingContext,
  shipId: string,
  stage: number,
  now: number,
  windX: number,
  windZ: number,
  pixelsPerShipUnit: number,
): void {
  const mastCount = getShipStageByIndex(DEFAULT_SHIP_CLASS, stage).appearance.mastPositions.length
  const anchors = [[-0.38, -0.6], [0.42, 0.12], [-0.12, 1.02]] as const
  const seed = [...shipId].reduce((value, character) => value + character.charCodeAt(0), 0)

  context.save()
  context.globalAlpha *= 0.7 + 0.25 * Math.sin(now / 170)
  context.beginPath()
  context.ellipse(0, 0, Math.max(1.2, 6 / pixelsPerShipUnit), Math.max(2.5, 11 / pixelsPerShipUnit), 0, 0, Math.PI * 2)
  context.strokeStyle = '#ff873b'
  context.lineWidth = Math.max(0.28, 1.8 / pixelsPerShipUnit)
  context.stroke()
  context.restore()

  anchors.slice(0, mastCount + 1).forEach(([anchorX, anchorY], index) => {
    const phase = now / 110 + seed * 0.13 + index * 2.1
    const height = 1.3 + (0.5 + 0.5 * Math.sin(phase)) * 0.5

    for (let puff = 0; puff < 3; puff++) {
      const progress = (now / 1500 + index * 0.31 + puff / 3 + seed * 0.007) % 1
      context.save()
      context.globalAlpha *= (1 - progress) * 0.65
      context.beginPath()
      context.ellipse(
        anchorX + windX * progress * 0.65 + Math.sin(phase + puff) * 0.06,
        anchorY + windZ * progress * 0.35 - height * 0.65 - progress * 1.15,
        0.16 + progress * 0.2,
        0.13 + progress * 0.16,
        0, 0, Math.PI * 2,
      )
      context.fillStyle = '#303d3b'
      context.fill()
      context.restore()
    }

    context.beginPath()
    context.moveTo(anchorX - 0.3, anchorY + 0.18)
    context.quadraticCurveTo(anchorX - 0.28, anchorY - height * 0.3,
      anchorX + Math.sin(phase) * 0.1 + windX * 0.08, anchorY - height)
    context.quadraticCurveTo(anchorX + 0.32, anchorY - height * 0.28, anchorX + 0.3, anchorY + 0.18)
    context.closePath()
    context.fillStyle = '#f05a24'
    context.fill()

    context.beginPath()
    context.moveTo(anchorX - 0.15, anchorY + 0.13)
    context.quadraticCurveTo(anchorX - 0.12, anchorY - height * 0.1,
      anchorX + Math.sin(phase + 1) * 0.06, anchorY - height * 0.65)
    context.quadraticCurveTo(anchorX + 0.16, anchorY - height * 0.08, anchorX + 0.15, anchorY + 0.13)
    context.closePath()
    context.fillStyle = '#ffdb69'
    context.fill()
  })
}