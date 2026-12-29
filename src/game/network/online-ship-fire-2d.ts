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

    anchors.slice(0, mastCount + 1).forEach(([anchorX, anchorY], index) => {
        const phase = now / 125 + seed * 0.13 + index * 2.1
        const flicker = 0.5 + 0.5 * Math.sin(phase)
        const height = 1.05 + flicker * 0.72 + Math.max(0, windZ) * 0.12
        const lean = windX * 0.2 + Math.sin(phase * 0.73) * 0.1

      context.save()
      context.globalAlpha *= 0.2 + flicker * 0.12
      context.beginPath()
      context.ellipse(anchorX, anchorY + 0.08, 0.34 + flicker * 0.06, 0.2, 0, 0, Math.PI * 2)
      context.fillStyle = '#ff6424'
      context.fill()
      context.restore()

    for (let puff = 0; puff < 3; puff++) {
      const progress = (now / 1500 + index * 0.31 + puff / 3 + seed * 0.007) % 1
      context.save()
        context.globalAlpha *= (1 - progress) * 0.38
      context.beginPath()
      context.ellipse(
          anchorX + windX * progress * 0.8 + Math.sin(phase + puff) * 0.08,
          anchorY + windZ * progress * 0.45 - height * 0.6 - progress * 1.05,
          0.12 + progress * 0.19,
          0.1 + progress * 0.15,
        0, 0, Math.PI * 2,
      )
        context.fillStyle = '#66706d'
      context.fill()
      context.restore()
    }

      for (const [offset, heightFactor, widthFactor, color, phaseOffset] of [
          [-0.14, 0.66, 0.72, '#d94320', -1.3],
          [0, 1, 1, '#f05a24', 0],
          [0.12, 0.78, 0.64, '#ff9d2e', 1.7],
          [-0.015, 0.48, 0.38, '#ffe18a', 0.8],
      ] as const) {
          const tonguePhase = phase + phaseOffset
          const tongueHeight = height * heightFactor * (0.88 + 0.12 * Math.sin(tonguePhase))
          const width = (0.2 + flicker * 0.045) * widthFactor
          const tipX = anchorX + offset + lean + Math.sin(tonguePhase) * 0.055
          const tipY = anchorY - tongueHeight
          context.beginPath()
        context.moveTo(anchorX + offset - width, anchorY + 0.12)
        context.quadraticCurveTo(
            anchorX + offset - width * 1.3, anchorY - tongueHeight * 0.28,
            tipX, tipY,
        )
        context.quadraticCurveTo(
            anchorX + offset + width * 1.5 + lean * 0.2, anchorY - tongueHeight * 0.36,
            anchorX + offset + width * 0.72, anchorY + 0.12,
        )
        context.closePath()
        context.fillStyle = color
        context.fill()
    }
  })
}