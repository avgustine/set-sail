export type GoldCoinContext = Pick<
  CanvasRenderingContext2D,
  | 'save' | 'restore' | 'translate' | 'rotate' | 'beginPath' | 'moveTo' | 'lineTo'
  | 'quadraticCurveTo' | 'closePath' | 'ellipse' | 'arc' | 'fill' | 'stroke'
  | 'fillStyle' | 'strokeStyle' | 'lineWidth' | 'globalAlpha'
>

export function drawGoldCoin(
  context: GoldCoinContext,
  x: number,
  y: number,
  pixelsPerUnit: number,
  now: number,
  seed: number,
): void {
  const pulse = 1 + 0.08 * Math.sin(now / 220 + seed)
  const radius = Math.max(3.2, pixelsPerUnit * 0.52) * pulse

  context.save()
  context.translate(x, y)
  context.rotate(now / 1800 + seed)

  context.beginPath()
  context.arc(0, 0, radius * 1.12, 0, Math.PI * 2)
  context.fillStyle = 'rgba(58, 38, 24, 0.32)'
  context.fill()

  context.beginPath()
  context.arc(0, 0, radius, 0, Math.PI * 2)
  context.fillStyle = '#dba83a'
  context.fill()

  context.beginPath()
  context.arc(0, 0, radius * 0.82, 0, Math.PI * 2)
  context.fillStyle = '#f4c95a'
  context.fill()

  context.beginPath()
  context.arc(0, 0, radius * 0.67, 0, Math.PI * 2)
  context.strokeStyle = '#fff0a1'
  context.lineWidth = Math.max(1, radius * 0.08)
  context.stroke()

  context.beginPath()
  context.arc(-radius * 0.22, -radius * 0.24, radius * 0.18, 0, Math.PI * 2)
  context.fillStyle = 'rgba(255, 255, 215, 0.78)'
  context.fill()

  const shine = ((now / 900 + seed) % 1)
  context.beginPath()
  context.moveTo(-radius * 0.58, -radius * 0.48)
  context.quadraticCurveTo(-radius * 0.1, -radius * (0.9 - shine * 0.16), radius * (0.25 - shine * 0.12), -radius * 0.35)
  context.quadraticCurveTo(radius * 0.05, -radius * 0.18, -radius * 0.32, -radius * 0.1)
  context.closePath()
  context.fillStyle = 'rgba(255, 247, 177, 0.62)'
  context.fill()

  context.beginPath()
  context.arc(-radius * 0.23, -radius * 0.1, radius * 0.14, 0, Math.PI * 2)
  context.arc(radius * 0.23, -radius * 0.1, radius * 0.14, 0, Math.PI * 2)
  context.fillStyle = '#7a4f28'
  context.fill()

  context.beginPath()
  context.moveTo(-radius * 0.08, radius * 0.08)
  context.quadraticCurveTo(0, radius * 0.23, radius * 0.08, radius * 0.08)
  context.lineTo(radius * 0.12, radius * 0.28)
  context.lineTo(-radius * 0.12, radius * 0.28)
  context.closePath()
  context.fillStyle = '#7a4f28'
  context.fill()

  context.beginPath()
  context.moveTo(-radius * 0.28, radius * 0.36)
  context.lineTo(radius * 0.28, radius * 0.36)
  context.lineTo(radius * 0.18, radius * 0.48)
  context.lineTo(-radius * 0.18, radius * 0.48)
  context.closePath()
  context.fillStyle = '#7a4f28'
  context.fill()

  context.restore()
}
