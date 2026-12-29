export interface HurricaneRender {
  x: number
  y: number
  eyeRadius: number
  wallRadius: number
  outerRadius: number
  pixelsPerUnit: number
  category: number
  phase: number
  time: number
  sprites: readonly HTMLCanvasElement[]
  drawSprite: (
    context: CanvasRenderingContext2D,
    sprite: HTMLCanvasElement,
    x: number,
    y: number,
    width: number,
    height: number,
    rotation: number,
    opacity: number,
    puffScale: number,
  ) => void
  cloudRandom: (column: number, row: number, salt: number) => number
  variantForCell: (column: number, row: number) => number
  puffScale: (time: number, phase: number, amplitude: number) => number
}

export function drawHurricane2D(
  context: CanvasRenderingContext2D,
  hurricane: HurricaneRender,
): void {
  const {
    x, y, eyeRadius, wallRadius, outerRadius, pixelsPerUnit, category, phase, time,
    sprites, drawSprite, cloudRandom, variantForCell, puffScale,
  } = hurricane

  const armCount = 4
  const puffsPerArm = 18
  for (let arm = 0; arm < armCount; arm++) {
    for (let puff = 0; puff < puffsPerArm; puff++) {
      const progress = puff / (puffsPerArm - 1)
      const radius = eyeRadius * 1.18 + (outerRadius * 0.96 - eyeRadius * 1.18) * progress
      const angle = phase + arm * (Math.PI * 2 / armCount) + progress * Math.PI * 1.55
      const puffX = x + Math.cos(angle) * radius
      const puffY = y + Math.sin(angle) * radius
      const puffSize = (6 + progress * 3 + cloudRandom(arm, puff, category) * 5) * pixelsPerUnit
      const puffOpacity = 0.36 + category * 0.025
      const variant = variantForCell(arm + category * 11, puff)
      const puffPhase = angle + cloudRandom(arm, puff, category + 5) * Math.PI * 2
      drawSprite(
        context,
        sprites[variant % sprites.length]!,
        puffX,
        puffY,
        puffSize,
        puffSize * 0.58,
        angle + Math.PI / 2,
        puffOpacity,
        puffScale(time, puffPhase, 0.045 + category * 0.004),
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

  const wallMiddle = (wallRadius + outerRadius) * 0.5
  context.beginPath()
  context.arc(x, y, wallMiddle, 0, Math.PI * 2)
  context.lineWidth = Math.max(2, (outerRadius - wallRadius))
  context.strokeStyle = `rgba(25, 39, 59, ${0.12 + category * 0.02})`
  context.stroke()

  context.beginPath()
  context.arc(x, y, eyeRadius, 0, Math.PI * 2)
  context.lineWidth = 2
  context.strokeStyle = 'rgba(185, 225, 225, 0.45)'
  context.stroke()
}
