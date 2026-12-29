export type HealthHeartContext = Pick<
  CanvasRenderingContext2D,
  | 'save' | 'restore' | 'translate' | 'scale' | 'beginPath' | 'moveTo' | 'bezierCurveTo'
  | 'lineTo' | 'closePath' | 'fill' | 'stroke' | 'clip' | 'fillStyle' | 'strokeStyle'
  | 'lineWidth' | 'shadowColor' | 'shadowBlur' | 'createLinearGradient'
>

export function drawHealthHeart(context: HealthHeartContext, x: number, y: number): void {
  context.save()
  context.translate(x, y)
  context.scale(0.54, 0.54)

  const traceHeart = () => {
    context.beginPath()
    context.moveTo(0, -28)
    context.bezierCurveTo(-9, -49, -29, -51, -43, -39)
    context.bezierCurveTo(-60, -24, -52, -7, -45, 9)
    context.bezierCurveTo(-34, 29, -10, 46, 0, 50)
    context.bezierCurveTo(10, 46, 34, 29, 45, 9)
    context.bezierCurveTo(52, -7, 60, -24, 43, -39)
    context.bezierCurveTo(29, -51, 9, -49, 0, -28)
    context.closePath()
  }

  context.save()
  context.translate(0, 4)
  traceHeart()
  context.fillStyle = '#a91f25'
  context.fill()
  context.restore()

  traceHeart()
  const heartFill = context.createLinearGradient(-34, -48, 34, 48)
  heartFill.addColorStop(0, '#ff9778')
  heartFill.addColorStop(0.34, '#ff654c')
  heartFill.addColorStop(0.72, '#ed3c32')
  heartFill.addColorStop(1, '#c52a28')
  context.fillStyle = heartFill
  context.shadowColor = 'rgba(111, 20, 23, 0.38)'
  context.shadowBlur = 6
  context.fill()
  context.shadowBlur = 0
  context.strokeStyle = '#b92727'
  context.lineWidth = 2.5
  context.stroke()

  context.save()
  traceHeart()
  context.clip()
  context.beginPath()
  context.moveTo(12, -43)
  context.bezierCurveTo(48, -40, 54, -8, 39, 15)
  context.bezierCurveTo(27, 33, 10, 45, 0, 50)
  context.lineTo(0, 29)
  context.bezierCurveTo(20, 15, 34, 0, 35, -17)
  context.bezierCurveTo(35, -29, 26, -38, 12, -43)
  context.closePath()
  const heartBevel = context.createLinearGradient(10, -20, 38, 40)
  heartBevel.addColorStop(0, 'rgba(190, 31, 34, 0)')
  heartBevel.addColorStop(1, 'rgba(111, 16, 23, 0.48)')
  context.fillStyle = heartBevel
  context.fill()
  context.restore()

  context.restore()
}