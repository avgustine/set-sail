export type DiamondContext = Pick<
  CanvasRenderingContext2D,
  | 'save' | 'restore' | 'translate' | 'rotate' | 'beginPath' | 'moveTo' | 'lineTo'
  | 'closePath' | 'ellipse' | 'fill' | 'stroke' | 'fillStyle' | 'strokeStyle' | 'lineWidth' | 'globalAlpha'
  | 'createRadialGradient' | 'createLinearGradient'
>

export function drawDiamond(
  context: DiamondContext,
  x: number,
  y: number,
  pixelsPerUnit: number,
  now: number,
  seed: number,
): void {
  const pulse = 1 + 0.08 * Math.sin(now / 210 + seed)
  const radius = Math.max(4, pixelsPerUnit * 0.58) * pulse

  context.save()
  context.translate(x, y)
  context.rotate(now / 2200 + seed)

  context.beginPath()
  context.ellipse(0, radius * 0.62, radius * 0.8, radius * 0.24, 0, 0, Math.PI * 2)
  context.fillStyle = 'rgba(20, 49, 73, 0.38)'
  context.fill()

  const glow = context.createRadialGradient(0, 0, radius * 0.1, 0, 0, radius * 1.35)
  glow.addColorStop(0, 'rgba(134,240,255,0.38)')
  glow.addColorStop(1, 'rgba(42,156,211,0)')
  context.save()
  context.globalAlpha *= 0.75
  context.beginPath()
  context.ellipse(0, 0, radius * 1.35, radius * 1.35, 0, 0, Math.PI * 2)
  context.fillStyle = glow
  context.fill()
  context.restore()

  const core = context.createRadialGradient(-radius * 0.15, -radius * 0.25, radius * 0.08, 0, 0, radius)
  core.addColorStop(0, 'rgba(255,255,255,0.98)')
  core.addColorStop(0.22, 'rgba(158,248,255,0.92)')
  core.addColorStop(0.68, 'rgba(57,190,217,0.88)')
  core.addColorStop(1, 'rgba(16,100,153,0.94)')

  context.beginPath()
  context.moveTo(0, -radius)
  context.lineTo(radius * 0.78, -radius * 0.08)
  context.lineTo(radius * 0.42, radius * 0.72)
  context.lineTo(0, radius)
  context.lineTo(-radius * 0.42, radius * 0.72)
  context.lineTo(-radius * 0.78, -radius * 0.08)
  context.closePath()
  context.fillStyle = core
  context.fill()
  context.strokeStyle = '#bdfaff'
  context.lineWidth = Math.max(1, radius * 0.07)
  context.stroke()

  context.beginPath()
  context.moveTo(0, -radius)
  context.lineTo(0, radius)
  context.lineTo(-radius * 0.42, radius * 0.72)
  context.lineTo(-radius * 0.78, -radius * 0.08)
  context.closePath()
  context.fillStyle = 'rgba(31, 145, 176, 0.72)'
  context.fill()

  context.beginPath()
  context.moveTo(0, -radius)
  context.lineTo(radius * 0.78, -radius * 0.08)
  context.lineTo(radius * 0.42, radius * 0.72)
  context.closePath()
  context.fillStyle = 'rgba(217, 255, 255, 0.66)'
  context.fill()

  const shine = ((now / 700 + seed) % 1)
  context.beginPath()
  context.moveTo(-radius * 0.5, -radius * 0.5)
  context.lineTo(-radius * (0.42 - shine * 0.18), -radius * 0.72)
  context.lineTo(-radius * 0.16, -radius * 0.34)
  context.closePath()
  context.fillStyle = 'rgba(255, 255, 255, 0.96)'
  context.fill()

  context.restore()
}
