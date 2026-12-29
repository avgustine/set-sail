import type { OceanRumBottle } from './ocean'

type RumBottleContext = Pick<
  CanvasRenderingContext2D,
  | 'save' | 'restore' | 'translate' | 'rotate' | 'beginPath' | 'moveTo' | 'lineTo'
  | 'quadraticCurveTo' | 'closePath' | 'ellipse' | 'fill' | 'stroke' | 'fillRect'
  | 'fillStyle' | 'strokeStyle' | 'lineWidth'
>

export function drawOnlineRumBottles(
  context: RumBottleContext,
  bottles: ReadonlyMap<string, OceanRumBottle>,
  camera: { x: number, z: number },
  pixelsPerUnit: number,
  width: number,
  height: number,
  now: number,
): void {
  const size = Math.max(4, pixelsPerUnit * 0.65)
  const margin = size * 2.2
  for (const bottle of bottles.values()) {
    const x = width / 2 + (bottle.x - camera.x) * pixelsPerUnit
    const y = height / 2 + (bottle.z - camera.z) * pixelsPerUnit
    if (x + margin < 0 || x - margin > width || y + margin < 0 || y - margin > height) continue

    const phase = now / 600 + bottle.x * 0.17 + bottle.z * 0.13
    context.save()
    context.translate(x, y)
    context.beginPath()
    context.ellipse(0, size * 0.57, size * 0.9, size * 0.31, 0, 0, Math.PI * 2)
    context.fillStyle = 'rgba(0, 25, 36, 0.32)'
    context.fill()
    context.strokeStyle = 'rgba(169, 236, 225, 0.48)'
    context.lineWidth = Math.max(1, size * 0.09)
    context.stroke()

    context.translate(0, Math.sin(phase) * size * 0.12)
    context.rotate(-0.22 + Math.sin(phase) * 0.06)
    context.beginPath()
    context.moveTo(-size * 0.24, -size * 0.82)
    context.lineTo(size * 0.24, -size * 0.82)
    context.lineTo(size * 0.24, -size * 0.5)
    context.quadraticCurveTo(size * 0.62, -size * 0.36, size * 0.62, -size * 0.05)
    context.lineTo(size * 0.62, size * 0.57)
    context.quadraticCurveTo(size * 0.62, size * 0.86, size * 0.35, size * 0.86)
    context.lineTo(-size * 0.35, size * 0.86)
    context.quadraticCurveTo(-size * 0.62, size * 0.86, -size * 0.62, size * 0.57)
    context.lineTo(-size * 0.62, -size * 0.05)
    context.quadraticCurveTo(-size * 0.62, -size * 0.36, -size * 0.24, -size * 0.5)
    context.closePath()
    context.fillStyle = '#9b4f20'
    context.fill()
    context.strokeStyle = '#f2ce86'
    context.lineWidth = Math.max(1, size * 0.12)
    context.stroke()

    context.fillStyle = '#d1a063'
    context.fillRect(-size * 0.27, -size * 1.04, size * 0.54, size * 0.26)
    context.fillStyle = '#f8e4ae'
    context.fillRect(-size * 0.48, size * 0.02, size * 0.96, size * 0.52)
    context.fillStyle = '#b34238'
    context.fillRect(-size * 0.1, size * 0.08, size * 0.2, size * 0.4)
    context.fillRect(-size * 0.23, size * 0.18, size * 0.46, size * 0.2)
    context.restore()
  }
}
